# AWS EC2 deployment

This deployment uses one EC2 instance for the static frontend and Express API, with Caddy handling HTTPS and routing. MongoDB Atlas provides the database. Using the same HTTPS origin for the frontend and API avoids browser cookie and CORS issues.

## Prerequisites

- An EC2 Linux instance with Docker Engine and the Docker Compose v2 plugin installed.
- A domain name and an Elastic IP assigned to the instance.
- A MongoDB Atlas cluster and database user. The connection URI must support replica-set transactions.
- In the EC2 security group, allow inbound TCP 80 and 443 from the internet. Allow SSH (TCP 22) only from your own IP.
- In MongoDB Atlas Network Access, allow only the EC2 Elastic IP. Do not allow `0.0.0.0/0`.

Create an `A` record for the deployment domain pointing to the Elastic IP. Caddy obtains and renews the HTTPS certificate automatically when the DNS record is active and ports 80/443 are reachable.

## Configure and deploy

Copy the project files to the EC2 instance, then from the project root:

```sh
cp .env.aws.example .env.aws
```

Edit `.env.aws` and set:

- `DOMAIN` to the DNS name pointing at this instance.
- `JWT_SECRET` to a unique random value of at least 32 characters (for example, generate one with `openssl rand -hex 32`).
- `MONGODB_URI` to the Atlas connection string for the application database. URL-encode special characters in the database username or password.
- To enable password recovery, set `AWS_REGION`, `SES_FROM_EMAIL` to a verified SES sender in that region, and `PASSWORD_RESET_URL` to `https://<DOMAIN>/login.html`. Attach a least-privilege EC2 instance role allowing `ses:SendEmail`; the AWS SDK uses its default credential chain. Do not put AWS access keys in the frontend or source control. SES sandbox accounts can only send to verified recipient addresses.

Keep `.env.aws` private, restrict its permissions (`chmod 600 .env.aws`), and never commit it. Validate Compose configuration before starting:

```sh
docker compose --env-file .env.aws -f compose.aws.yaml config --quiet
docker compose --env-file .env.aws -f compose.aws.yaml up -d --build
```

Check `https://<DOMAIN>/health`; it should return `{"success":true,"message":"API is ready."}`. The application is at `https://<DOMAIN>/` and the API documentation is at `https://<DOMAIN>/api-docs`.

For a demo or staging database only, seed fictional users and records with:

```sh
docker compose --env-file .env.aws -f compose.aws.yaml exec -e NODE_ENV=development api npm run seed
```

The seeded development accounts use password `DemoPassword@123`. Do not seed demo accounts or fictional records into a production database. Establish a secure production administrator-provisioning process before using real customer data.

## Operations

```sh
docker compose --env-file .env.aws -f compose.aws.yaml logs -f api web
docker compose --env-file .env.aws -f compose.aws.yaml pull web
docker compose --env-file .env.aws -f compose.aws.yaml up -d --build
```

Back up MongoDB Atlas separately and test restores. The EC2 instance and its Docker volumes are not a database backup strategy. Apply OS security updates, restrict SSH, and store production secrets in an AWS secrets service rather than in a broadly accessible file.
