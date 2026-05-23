output "s3_bucket_name" {
  value = aws_s3_bucket.documents.bucket
}

output "dynamodb_table_name" {
  value = aws_dynamodb_table.students.name
}

output "localstack_endpoint" {
  value = "http://localhost:4566"
}
