# SmartStock: Day 1 start

## 0. Check tools
java -version     (21 or newer)
mvn -v            (optional, the project has ./mvnw)
docker --version
node -v           (20+, needed later for the frontend)
git --version

## 1. Create the project folder
mkdir smartstock && cd smartstock
(copy everything from this starter folder into it: .gitignore, .env.example, docker-compose.yml, CLAUDE.md)
cp .env.example .env
git init

## 2. Generate the Spring Boot backend (Git Bash / macOS / Linux; on Windows PowerShell use curl.exe)
mkdir backend && cd backend
curl https://start.spring.io/starter.zip \
  -d type=maven-project -d language=java -d javaVersion=21 \
  -d groupId=com.smartstock -d artifactId=smartstock-api -d name=smartstock-api \
  -d packageName=com.smartstock \
  -d dependencies=web,security,data-jpa,validation,postgresql,flyway,actuator,lombok,testcontainers \
  -o api.zip
unzip api.zip && rm api.zip
(Alternative: use https://start.spring.io with the same choices and the default Spring Boot version.)

## 3. Add the config and migration
rm src/main/resources/application.properties
copy backend-files/src/main/resources/application.yml  -> backend/src/main/resources/application.yml
copy backend-files/src/main/resources/db/migration/V1__init.sql -> backend/src/main/resources/db/migration/V1__init.sql

## 4. Start the database and the API
cd ..                      (project root)
docker compose up -d
cd backend && ./mvnw spring-boot:run
Look for a log line like: Successfully applied 1 migration to schema "public"
If startup says "Unsupported Database: PostgreSQL", add the dependency org.flywaydb:flyway-database-postgresql to pom.xml.
Spring Security locks everything by default, so /actuator/health returns 401 until we add our security config. That is expected.

## 5. Verify the schema
docker compose exec db psql -U smartstock -d smartstock -c "\dt"
Expect 11 tables plus flyway_schema_history.

Try the safety nets (they should all FAIL with an error, which is the point):
docker compose exec db psql -U smartstock -d smartstock -c "INSERT INTO items (sku,name_en,unit,quantity) VALUES ('T1','Test','kg',-1);"
docker compose exec db psql -U smartstock -d smartstock -c "UPDATE stock_movements SET quantity = 1;"   (no rows yet, so first insert a movement later)

## 6. Commit
git add . && git commit -m "chore: init project, schema V1, claude guide"

## 7. Open Claude Code in the project root and give it this first task
Read CLAUDE.md. Confirm the backend builds and Flyway applied V1. Do not edit V1__init.sql.
Then list the pom.xml dependencies and tell me if anything is missing for JWT auth.
Do not write code yet.
