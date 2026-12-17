"""Velas de 1 minuto da API pública da Bybit (v5, sem chave). Só o spot.

A Bybit devolve no máximo 1000 velas por pedido, da mais recente para a mais
antiga, e põe os erros no corpo (`retCode`), mesmo com HTTP 200. O limite é do
IP (600 pedidos em 5 s): um intervalo mínimo entre pedidos chega para não lá
chegar, e um 403 ou o `retCode` 10006 param todas as threads um bocado. Uma
ligação cortada, um timeout ou um 5xx repetem-se, como na Binance.
"""

import logging
import threading
import uuid
from datetime import datetime, timezone

import requests

from . import control

log = logging.getLogger(__name__)

KLINES = "https://api.bybit.com/v5/market/kline"
PAGE = 1000
MINUTE_MS = 60_000
DAY_MS = 86_400_000

# O spot da Bybit abriu em 2021: antes disso não há velas
EARLIEST_MS = int(datetime(2021, 1, 1, tzinfo=timezone.utc).timestamp() * 1000)

# As tentativas numa ligação cortada, num timeout ou num 5xx
RETRIES = 6
# Muito abaixo dos 120 pedidos por segundo do IP
LIMITER = control.RateLimiter(min_interval=0.1)
# A espera quando a Bybit diz que são demasiados pedidos
RATE_PAUSE_S = 10

_local = threading.local()


def _session() -> requests.Session:
    session = getattr(_local, "session", None)
    if session is None:
        session = _local.session = requests.Session()
    return session


def _retry_delay(failures: int) -> float:
    return 1 + failures * 2


def _get(params: dict) -> list:
    """Uma página de velas ([início ms, abertura, máxima, mínima, fecho, volume, valor], em texto)."""
    failures = 0
    while True:
        LIMITER.acquire()
        try:
            response = _session().get(KLINES, params=params, timeout=30)
        except (requests.ConnectionError, requests.Timeout) as error:
            failures += 1
            if failures >= RETRIES:
                raise RuntimeError(f"A Bybit não respondeu depois de {RETRIES} tentativas: {error}") from error
            log.warning("Bybit sem resposta (%s), à espera %ss", error, _retry_delay(failures))
            control.sleep(_retry_delay(failures))
            continue

        if response.status_code in (403, 429):
            log.warning("Bybit pediu para esperar (HTTP %s)", response.status_code)
            LIMITER.pause(RATE_PAUSE_S)
            continue

        if response.status_code >= 500:
            failures += 1
            if failures >= RETRIES:
                response.raise_for_status()
            log.warning("Bybit respondeu HTTP %s, à espera %ss", response.status_code, _retry_delay(failures))
            control.sleep(_retry_delay(failures))
            continue

        response.raise_for_status()
        body = response.json()
        code = body.get("retCode")
        if code == 10006:
            log.warning("Bybit: demasiados pedidos, à espera %ss", RATE_PAUSE_S)
            LIMITER.pause(RATE_PAUSE_S)
            continue
        if code != 0:
            raise RuntimeError(f"A Bybit recusou o pedido: {code} {body.get('retMsg')}")
        return (body.get("result") or {}).get("list") or []


def first_candle_ms(symbol: str, until_ms: int) -> int | None:
    """O início do primeiro dia com velas (ms UTC), procurando aos blocos de
    1000 dias a partir de 2021; nulo se não houver nenhuma até `until_ms`
    (a Bybit não diz quando listou um par do spot)."""
    cursor = EARLIEST_MS
    while cursor < until_ms:
        end = min(cursor + PAGE * DAY_MS, until_ms)
        page = _get({"category": "spot", "symbol": symbol, "interval": "D", "start": cursor, "end": end - 1, "limit": PAGE})
        if page:
            return min(int(row[0]) for row in page)
        cursor = end
    return None


def fetch_candles(instrument_id: str, symbol: str, start_ms: int, end_ms: int) -> list[list]:
    """Velas com abertura em [start_ms, end_ms[, já nas colunas do ClickHouse
    (o volume na cotada é o `turnover`; o nº de negócios a Bybit não dá)."""
    instrument_uuid = uuid.UUID(instrument_id)
    rows: dict[int, list] = {}
    cursor = start_ms

    while cursor < end_ms:
        control.check()
        window_end = min(cursor + PAGE * MINUTE_MS, end_ms)
        page = _get(
            {"category": "spot", "symbol": symbol, "interval": "1", "start": cursor, "end": window_end - 1, "limit": PAGE}
        )
        for start, open_, high, low, close, volume, turnover in page:
            start = int(start)
            if start < cursor or start >= window_end:
                continue
            rows[start] = [
                instrument_uuid,
                datetime.fromtimestamp(start / 1000, tz=timezone.utc),
                float(open_),
                float(high),
                float(low),
                float(close),
                float(volume),
                float(turnover),
                None,
            ]
        cursor = window_end

    return [rows[start] for start in sorted(rows)]
