.PHONY: dev docker-build local-up local-down local-logs local-ps production-up production-down production-logs production-ps

PORT ?= 3000
IMAGE ?= online-market-web:local
LOCAL_ENV ?= build/.env
LOCAL_COMPOSE := docker compose --env-file $(LOCAL_ENV) -f build/docker-compose.yml
PRODUCTION_ENV ?= build/.env
PRODUCTION_COMPOSE := docker compose --env-file $(PRODUCTION_ENV) -f build/production/docker-compose.yml

dev:
	python3 -m http.server $(PORT) --bind 127.0.0.1

docker-build:
	docker build -f build/Dockerfile -t $(IMAGE) .

local-up:
	$(LOCAL_COMPOSE) up --build --detach

local-down:
	$(LOCAL_COMPOSE) down -v

local-logs:
	$(LOCAL_COMPOSE) logs --follow web

local-ps:
	$(LOCAL_COMPOSE) ps

production-up:
	@test -f "$(PRODUCTION_ENV)" || { echo "$(PRODUCTION_ENV) is missing; copy build/.env.example and set GATEWAY_UPSTREAM" >&2; exit 1; }
	$(PRODUCTION_COMPOSE) up --build --detach

production-down:
	$(PRODUCTION_COMPOSE) down

production-logs:
	$(PRODUCTION_COMPOSE) logs --follow web

production-ps:
	$(PRODUCTION_COMPOSE) ps
