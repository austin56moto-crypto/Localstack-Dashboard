# Terraform LocalStack Dashboard

Local AWS simulation environment with Terraform, Docker Compose, LocalStack Pro, AWS CLI, and a small browser dashboard.

## Resources

- S3 bucket: `tp-localstack-dev-documents`
- DynamoDB table: `tp-localstack-dev-students`
- LocalStack endpoint: `http://localhost:4566`
- Dashboard: `http://127.0.0.1:5173`

## Start

Create `.env` from the example and set your LocalStack token:

```bash
cp .env.example .env
```

Start LocalStack:

```bash
docker compose up -d
```

Apply Terraform:

```bash
cd terraform
terraform init
terraform apply
```

Start the dashboard:

```bash
cd ..
npm run ui
```

## Verify

```bash
curl http://localhost:4566/_localstack/info
```

```bash
AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_DEFAULT_REGION=us-east-1 \
aws --endpoint-url=http://localhost:4566 s3 ls
```

```bash
AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_DEFAULT_REGION=us-east-1 \
aws --endpoint-url=http://localhost:4566 dynamodb list-tables
```

## Stop

```bash
docker compose down
```

To remove persisted LocalStack data as well:

```bash
docker compose down -v
```
