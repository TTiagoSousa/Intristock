"""Horários → Por entrada: cada entrada da estratégia pela hora de Lisboa a que abriu.

Por entrada: o nome, a direção, o preço (ao mercado ou num nível), os dias e as horas de
Lisboa em que o horário dela deixa entrar (nulos = sem horário; o horário é no fuso da
estratégia e passa-se para Lisboa numa semana do período), os trades, os stops e, por hora,
os que fecharam no stop, a ganhar ou noutra saída. Por baixo, a grelha entrada × bloco de 4
horas (trades, win rate e expectancy em R; esbatida abaixo de `MIN_TRADES`). O ecrã só
desenha.
"""

import numpy as np

from ..engine.clock import Clock, _allowed
from ..engine.entries import normalize
from ..engine.models import Trade
from .hour_map import TIMEZONE
from .hours_common import closed, entries_of, expectancy_r, local, win_rate

HOURS = 24
BLOCK_HOURS = 4
MIN_TRADES = 5
DAY_MS = 86_400_000
HOUR_MS = 3_600_000
MINUTE_MS = 60_000
WEEK_MINUTES = 7 * 24 * 60


def _window(schedule: dict | None, strategy: dict, start_ms: int) -> tuple[list[int] | None, list[int] | None]:
    """Os dias (0 = segunda) e as horas de Lisboa em que o horário deixa entrar."""
    if not (schedule or {}).get("rules"):
        return None, None
    # A segunda (UTC) a seguir ao início, uma semana de minutos
    monday = (start_ms // DAY_MS + (7 - (start_ms // DAY_MS + 3) % 7)) * DAY_MS
    times = monday + np.arange(WEEK_MINUTES, dtype=np.int64) * MINUTE_MS
    end = int(times[-1]) + DAY_MS
    allowed = _allowed(Clock(strategy.get("timezone"), monday, end).local(times), schedule)
    if allowed is None:
        return None, None
    lisbon = Clock(TIMEZONE, monday, end).local(times[allowed])
    days = sorted({int(day) for day in (lisbon // DAY_MS + 3) % 7})
    hours = sorted({int(hour) for hour in (lisbon % DAY_MS) // HOUR_MS})
    return days, hours


def _kind(trade: Trade) -> str:
    if trade.exit_reason == "stop_loss":
        return "stop"
    return "win" if trade.pnl > 0 else "other"


def _price(entry: dict) -> str:
    price = entry.get("price")
    return "market" if not price or price == "market" or (isinstance(price, dict) and price.get("kind") == "market") else "level"


def _cell(trades: list[Trade]) -> dict | None:
    if not trades:
        return None
    return {"n": len(trades), "win": win_rate(trades), "r": expectancy_r(trades)}


def hour_by_entry_block(trades: list[Trade], strategy: dict, start_ms: int) -> dict:
    """O bloco gravado em `SimulationRun.hourByEntry`."""
    done = closed(trades)
    entries = normalize(strategy)
    rows = []
    for item in entries_of(done, strategy):
        rule = item["rule"]
        entry = entries[rule - 1] if 0 < rule <= len(entries) else {}
        mine = [trade for trade in done if trade.entry_rule == rule]
        hours = [{"hour": hour, "win": 0, "stop": 0, "other": 0} for hour in range(HOURS)]
        blocks: list[list[Trade]] = [[] for _ in range(HOURS // BLOCK_HOURS)]
        for trade in mine:
            hour = local(trade.entry_time).hour
            hours[hour][_kind(trade)] += 1
            blocks[hour // BLOCK_HOURS].append(trade)
        days, allowed = _window(entry.get("schedule"), strategy, start_ms)
        rows.append(
            item
            | {
                "side": entry.get("side") or (mine[0].side if mine else None),
                "price": _price(entry),
                "days": days,
                "hours": allowed,
                "n": len(mine),
                "stops": sum(trade.exit_reason == "stop_loss" for trade in mine),
                "byHour": hours,
                "blocks": [_cell(block) for block in blocks],
            }
        )
    return {"minTrades": MIN_TRADES, "blockHours": BLOCK_HOURS, "entries": rows}
