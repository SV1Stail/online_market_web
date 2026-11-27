.PHONY: dev docker-build local-up local-down local-logs local-ps

PORT ?= 3000
IMAGE ?= online-market-web:local
LOCAL_ENV ?= build/.env
LOCAL_COMPOSE := docker compose --env-file $(LOCAL_ENV) -f build/docker-compose.yml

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
