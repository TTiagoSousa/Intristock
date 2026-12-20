"""Sessões e gaps → Sessões mundiais: as regras de sessão, cada uma corrida no motor outra vez
(em `lite`) com a estratégia igual e só a regra a mais.

- `weekend_close`: fecha tudo à sexta às 20h UTC e não entra até domingo às 23h UTC;
- `no_weekend`: não entra ao sábado nem ao domingo (UTC);
- `ny_close`: fecha tudo no fecho de Nova Iorque (16h de lá, de segunda a sexta);
- `no_midnight`: não entra na vela que abre às 00h UTC.

O motor já sabe fazer isto com as variantes internas (`_closedWindows`, janelas em ms UTC que
fecham as posições como um período excluído, e `_blockedUtc`, horas bloqueadas na hora UTC).
Cada linha leva os trades, o retorno, a diferença para a estratégia como está, o drawdown
máximo e, com a validação fora da amostra (`outOfSamplePct`), o retorno fora dela.
"""

from collections.abc import Callable
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import numpy as np

from ..engine import run
from ..engine.capital import _deposits
from ..engine.summary import _samples
from ..market.candles import Bars, Candles
from .sessions_common import DAY_MS, HOUR_MS

NEW_YORK = ZoneInfo("America/New_York")
RULES = ("weekend_close", "no_weekend", "ny_close", "no_midnight")


def _weekends(start_ms: int, end_ms: int) -> list[tuple[int, int]]:
    """De sexta às 20h UTC a domingo às 23h UTC, todas as semanas do período."""
    windows = []
    day = start_ms // DAY_MS - 7
    friday = day + (4 - (day + 3) % 7) % 7
    while friday * DAY_MS < end_ms:
        windows.append((friday * DAY_MS + 20 * HOUR_MS, (friday + 2) * DAY_MS + 23 * HOUR_MS))
        friday += 7
    return windows


def _ny_closes(start_ms: int, end_ms: int) -> list[tuple[int, int]]:
    """Um minuto às 16h de Nova Iorque, de segunda a sexta: as posições fecham ali."""
    windows = []
    day = datetime.fromtimestamp(start_ms / 1000, tz=NEW_YORK).date() - timedelta(days=1)
    while True:
        close = datetime(day.year, day.month, day.day, 16, tzinfo=NEW_YORK)
        ms = int(close.timestamp() * 1000)
        if ms >= end_ms:
            break
        if close.weekday() < 5:
            windows.append((ms, ms + 60_000))
        day += timedelta(days=1)
    return windows


def _variant(strategy: dict, rule: str, start_ms: int, end_ms: int) -> dict:
    variant = dict(strategy)
    if rule == "weekend_close":
        variant["_closedWindows"] = list(strategy.get("_closedWindows") or []) + _weekends(start_ms, end_ms)
    elif rule == "no_weekend":
        variant["_blockedUtc"] = list(strategy.get("_blockedUtc") or []) + [{"days": [5, 6]}]
    elif rule == "ny_close":
        variant["_closedWindows"] = list(strategy.get("_closedWindows") or []) + _ny_closes(start_ms, end_ms)
    else:
        variant["_blockedUtc"] = list(strategy.get("_blockedUtc") or []) + [{"from": "00:00", "to": "00:01"}]
    return variant


def _row(rule: str, trades, summary: dict, bars: Bars, strategy: dict, start_ms: int, end_ms: int) -> dict:
    out = None
    split = strategy.get("outOfSamplePct")
    if split:
        times, amounts = _deposits(strategy, start_ms, end_ms)
        first_bar = int(np.searchsorted(bars.time, start_ms, side="left"))
        samples = _samples(
            trades, float(summary["initialCapital"]), np.asarray(times, np.int64), np.asarray(amounts, float),
            bars, first_bar, end_ms, float(split),
        )
        out = samples["outOfSample"]["netProfitPct"]
    return {
        "rule": rule,
        "n": len(trades),
        "returnPct": summary["netProfitPct"],
        "maxDrawdownPct": summary["maxDrawdownPct"],
        "outPct": out,
    }


def session_rules(
    bars: Bars,
    minutes: Candles,
    strategy: dict,
    start_ms: int,
    timeframe: str,
    funding,
    trades,
    summary: dict,
    check: Callable[[], None],
) -> dict:
    """As linhas da tabela: a estratégia como está e cada regra. `check` para a meio se
    mandaram cancelar."""
    end_ms = int(minutes.time[-1]) + 60_000
    base = _row("current", trades, summary, bars, strategy, start_ms, end_ms)
    rows = [base]
    for rule in RULES:
        variant = _variant(strategy, rule, start_ms, end_ms)
        own, own_summary, _ = run(bars, minutes, variant, start_ms, lambda *_: check(), timeframe, funding, lite=True)
        rows.append(_row(rule, own, own_summary, bars, variant, start_ms, end_ms))
    return {"outOfSample": bool(strategy.get("outOfSamplePct")), "rows": rows}
