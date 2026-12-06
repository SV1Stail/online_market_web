# Гольфстрим

Витрина замороженной продукции и вход сотрудника. Данные приходят из HTTP API `online_market_gateway`.

## Локально

После `make backend-local-up` в `online_market` и `make local-up` в
`online_market_gateway` запустите Docker-веб из этого каталога:

```shell
make local-up
```

Откройте [http://localhost:3000](http://localhost:3000). Браузер обращается
к `/api` на том же адресе; nginx проксирует запросы на gateway через общую
Docker-сеть. Настройки находятся в игнорируемом `build/.env`; шаблон —
`build/.env.example`. Для остановки используйте `make local-down`.

Для запуска статики без Docker после поднятия API и gateway из этого каталога:

```shell
make dev
```

Откройте [http://localhost:3000](http://localhost:3000). В этом режиме запросы
идут напрямую на `http://127.0.0.1:8082`.

## Образ

```shell
make -C frontend docker-build
```

Контейнер отдаёт статику и проксирует `/api` на `GATEWAY_UPSTREAM` (по умолчанию `gateway:8080`). Браузер в этом режиме ходит на тот же origin.

## На сервере

Caddy на хосте принимает HTTPS и передаёт запросы на `127.0.0.1:3000`.
В игнорируемом `build/.env` укажите `GATEWAY_UPSTREAM` как `host:port` gateway
и оставьте `API_BASE` пустым. Из этого каталога:

```shell
make production-up
```

Контейнер публикует порт только на `127.0.0.1`. Остановка — `make production-down`,
журнал — `make production-logs`.
