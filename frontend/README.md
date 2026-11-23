# Гольфстрим

Витрина замороженной продукции и вход сотрудника. Данные приходят из HTTP API `online_market_gateway`.

## Локально

Поднимите API и gateway из `online_market`. Затем из этого репозитория:

```shell
make -C frontend dev
```

Откройте [http://localhost:3000](http://localhost:3000). Адрес `127.0.0.1` не подойдёт: gateway разрешает origin `http://localhost:3000`. Запросы идут на `http://127.0.0.1:8082`.

## Образ

```shell
make -C frontend docker-build
```

Контейнер отдаёт статику и проксирует `/api` на `GATEWAY_UPSTREAM` (по умолчанию `gateway:8080`). Браузер в этом режиме ходит на тот же origin.
