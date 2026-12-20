PYTHON ?= python3
MAVEN_ARGS ?=
ifeq ($(shell uname -s),Darwin)
JAVA_HOME ?= $(shell /usr/libexec/java_home -v 17 2>/dev/null)
export JAVA_HOME
endif

.PHONY: dev dev-seed check repository backend frontend integration format format-check lint test security build quality-probes

check: repository backend frontend

dev:
	npm run dev:all

dev-seed:
	docker compose -f compose.yaml exec -T \
		-e DAMTAP_DEMO_OWNER_SUBJECT="$${DAMTAP_DEMO_OWNER_SUBJECT:-damtap-local-owner}" \
		db sh -ec 'exec psql -X -h /var/run/postgresql -U "$$POSTGRES_USER" \
		-d "$$POSTGRES_DB" -v ON_ERROR_STOP=1 -v owner_subject="$$DAMTAP_DEMO_OWNER_SUBJECT"' \
		< scripts/seed-dev.sql

repository:
	$(PYTHON) scripts/quality.py repository

backend:
	cd backend && ./mvnw -B -ntp $(MAVEN_ARGS) clean verify

frontend:
	npm run format:check
	npm run typecheck
	npm run lint
	npm test
	npm run build

integration:
	cd backend && ./mvnw -B -ntp $(MAVEN_ARGS) -Ppostgres-it clean verify

format:
	$(PYTHON) scripts/quality.py format
	cd backend && ./mvnw -B -ntp $(MAVEN_ARGS) spotless:apply
	npm run format

format-check:
	$(PYTHON) scripts/quality.py format-check
	cd backend && ./mvnw -B -ntp $(MAVEN_ARGS) spotless:check
	npm run format:check

lint: repository
	cd backend && ./mvnw -B -ntp $(MAVEN_ARGS) compile spotless:check spotbugs:check pmd:check pmd:cpd-check
	npm run typecheck
	npm run lint

test:
	cd backend && ./mvnw -B -ntp $(MAVEN_ARGS) test
	npm test

security: repository
	$(PYTHON) scripts/quality.py secrets-history
	cd backend && ./mvnw -B -ntp $(MAVEN_ARGS) dependency:list -DincludeScope=runtime -DoutputFile=target/dependencies.txt
	cd backend && $(PYTHON) scripts/audit-dependencies.py
	npm audit --audit-level=info

build: backend
	npm run build

quality-probes:
	$(PYTHON) scripts/verify-quality-gates.py $(PROBE_ARGS)
