.PHONY: dev docker-build

PORT ?= 9876
IMAGE ?= online-market-web:local

dev:
	python3 -m http.server $(PORT) --bind 127.0.0.1

docker-build:
	docker build -f build/Dockerfile -t $(IMAGE) .
