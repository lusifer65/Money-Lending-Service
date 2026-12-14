-- One-time local setup: creates the app role and database (idempotent).
-- Run through `npm run db:setup`, which passes app_user / app_pw / app_db from DATABASE_URL.
SELECT format('CREATE ROLE %I LOGIN', :'app_user')
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = :'app_user')\gexec

-- CREATEDB lets `prisma migrate dev` create its temporary shadow database. Not a superuser.
ALTER ROLE :"app_user" WITH LOGIN CREATEDB NOSUPERUSER PASSWORD :'app_pw';

SELECT format('CREATE DATABASE %I OWNER %I ENCODING ''UTF8''', :'app_db', :'app_user')
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = :'app_db')\gexec

REVOKE ALL ON DATABASE :"app_db" FROM PUBLIC;
GRANT ALL ON DATABASE :"app_db" TO :"app_user";
