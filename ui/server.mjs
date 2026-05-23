import { execFile } from "node:child_process";
import { createReadStream, promises as fs } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const publicDir = join(__dirname, "public");

const port = Number(process.env.PORT || 5173);
const host = process.env.HOST || "127.0.0.1";
const endpoint = process.env.LOCALSTACK_ENDPOINT || "http://localhost:4566";
const region = process.env.AWS_DEFAULT_REGION || "us-east-1";
const bucketName = process.env.S3_BUCKET_NAME || "tp-localstack-dev-documents";
const tableName = process.env.DYNAMODB_TABLE_NAME || "tp-localstack-dev-students";

const awsEnv = {
  ...process.env,
  AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID || "test",
  AWS_SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY || "test",
  AWS_DEFAULT_REGION: region,
};

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

function aws(args) {
  return new Promise((resolve, reject) => {
    execFile("aws", ["--endpoint-url", endpoint, ...args], { env: awsEnv }, (error, stdout, stderr) => {
      if (error) {
        error.message = stderr || error.message;
        reject(error);
        return;
      }

      resolve(stdout.trim());
    });
  });
}

async function awsJson(args, fallback = {}) {
  const output = await aws(args);
  return output ? JSON.parse(output) : fallback;
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(payload));
}

async function readJson(request) {
  let body = "";

  for await (const chunk of request) {
    body += chunk;

    if (body.length > 100_000) {
      throw new Error("Request body is too large.");
    }
  }

  return body ? JSON.parse(body) : {};
}

async function getOverview() {
  const [localstackInfo, buckets, objects, tables, tableScan] = await Promise.all([
    fetch(`${endpoint}/_localstack/info`).then((response) => response.json()),
    awsJson(["s3api", "list-buckets"]),
    awsJson(["s3api", "list-objects-v2", "--bucket", bucketName], { Contents: [] }),
    awsJson(["dynamodb", "list-tables"]),
    awsJson(["dynamodb", "scan", "--table-name", tableName], { Items: [], Count: 0 }),
  ]);

  return {
    endpoint,
    region,
    bucketName,
    tableName,
    localstack: localstackInfo,
    buckets: buckets.Buckets || [],
    objects: objects.Contents || [],
    tables: tables.TableNames || [],
    students: tableScan.Items || [],
    studentCount: tableScan.Count || 0,
  };
}

async function handleApi(request, response) {
  if (request.method === "GET" && request.url === "/api/overview") {
    sendJson(response, 200, await getOverview());
    return;
  }

  if (request.method === "POST" && request.url === "/api/s3-object") {
    const { key, body } = await readJson(request);

    if (!key || typeof key !== "string") {
      sendJson(response, 400, { error: "Object key is required." });
      return;
    }

    const tempFile = join(tmpdir(), `localstack-dashboard-${Date.now()}.txt`);
    await fs.writeFile(tempFile, body || "", "utf8");

    try {
      await aws(["s3api", "put-object", "--bucket", bucketName, "--key", key, "--body", tempFile]);
    } finally {
      await fs.rm(tempFile, { force: true });
    }

    sendJson(response, 201, { key });
    return;
  }

  if (request.method === "POST" && request.url === "/api/student") {
    const { studentId } = await readJson(request);

    if (!studentId || typeof studentId !== "string") {
      sendJson(response, 400, { error: "Student ID is required." });
      return;
    }

    await aws([
      "dynamodb",
      "put-item",
      "--table-name",
      tableName,
      "--item",
      JSON.stringify({ student_id: { S: studentId } }),
    ]);
    sendJson(response, 201, { studentId });
    return;
  }

  sendJson(response, 404, { error: "Not found." });
}

async function serveStatic(request, response) {
  const url = new URL(request.url, `http://${request.headers.host}`);
  const requestedPath = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  const filePath = normalize(join(publicDir, requestedPath));

  if (!filePath.startsWith(publicDir)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  try {
    await fs.access(filePath);
    response.writeHead(200, {
      "Content-Type": contentTypes[extname(filePath)] || "application/octet-stream",
    });
    createReadStream(filePath).pipe(response);
  } catch {
    response.writeHead(404);
    response.end("Not found");
  }
}

createServer(async (request, response) => {
  try {
    if (request.url.startsWith("/api/")) {
      await handleApi(request, response);
      return;
    }

    await serveStatic(request, response);
  } catch (error) {
    sendJson(response, 500, { error: error.message });
  }
}).listen(port, host, () => {
  console.log(`LocalStack dashboard: http://${host}:${port}`);
});
