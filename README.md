Mini Job Processing Platform (MVP)

Example:
{
"type": "email",
"priority": "high",
"payload": { "to": "test@mail.com
" },
"idempotency_key": "key123"
}

Status will be PENDING → then COMPLETED (sometimes FAILED)

Get tasks → GET /tasks

Rate limit:

Send 6 requests in a row → 6th will return 429
(limit is 5 email tasks per minute)

Idempotency:

Using the same idempotency_key → returns 409 Conflict

ADMIN:

Make yourself admin:

psql -h localhost -p 5432 -U postgres -d mini_job_platform -c "UPDATE users SET role='ADMIN' WHERE email='your_email';"

Then login again to get a new token

What ADMIN can do:

GET /metrics → see stats
POST /tasks/{id}/reprocess → retry failed task
GET /tasks → see all tasks

How it works:

You create a task

It is saved in DB (PENDING)

Sent to Redis (BullMQ)

Worker processes it

Status gets updated

Important:

No duplicates (idempotency)
Retry (3 attempts)
Role-based access
Rate limiting
Swagger included
DTO validation is enabled