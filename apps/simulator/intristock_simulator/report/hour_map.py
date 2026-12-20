"""Horários → Hora × dia: o mapa dia da semana × hora dos trades fechados.

Sete dias (0 = segunda) × 24 horas na hora de Lisboa (com a hora de verão), uma vez
pela hora a que cada trade abriu e outra pela hora a que fechou. Cada célula junta os
trades desse dia e dessa hora: quantos, o P&L médio, a win rate e a % que saiu no stop.
Uma célula sem trades fica nula (não a zero). O total de cada dia soma os trades e, nas
outras métricas, é a média das células com valor. O ecrã só escolhe a métrica e a hora,
as cores e o esbatido (menos de `MIN_TRADES`).
"""

from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from ..engine.models import Trade

TIMEZONE = "Europe/Lisbon"
# Abaixo disto a célula aparece esbatida: o valor é pouco fiável
MIN_TRADES = 3
DAYS = 7
HOURS = 24
METRICS = ("pnl", "win", "stops")


def _slot(ms: int, zone: ZoneInfo) -> tuple[int, int]:
    """O dia da semana (0 = segunda) e a hora de um instante, na hora de Lisboa."""
    local = datetime.fromtimestamp(ms / 1000, tz=timezone.utc).astimezone(zone)
    return local.weekday(), local.hour


def _cell(trades: list[Trade]) -> dict | None:
    if not trades:
        return None
    count = len(trades)
    return {
        "n": count,
        "pnl": sum(trade.pnl for trade in trades) / count,
        "win": sum(trade.pnl > 0 for trade in trades) / count * 100,
        "stops": sum(trade.exit_reason == "stop_loss" for trade in trades) / count * 100,
    }


def _day_total(cells: list[dict | None]) -> dict | None:
    filled = [cell for cell in cells if cell]
    if not filled:
        return None
    total = {"n": sum(cell["n"] for cell in filled)}
    for metric in METRICS:
        total[metric] = sum(cell[metric] for cell in filled) / len(filled)
    return total


def _grid(trades: list[Trade], time_of, zone: ZoneInfo) -> dict:
    groups: list[list[list[Trade]]] = [[[] for _ in range(HOURS)] for _ in range(DAYS)]
    for trade in trades:
        day, hour = _slot(time_of(trade), zone)
        groups[day][hour].append(trade)
    cells = [[_cell(group) for group in row] for row in groups]
    return {"cells": cells, "days": [_day_total(row) for row in cells]}


def hour_map_block(trades: list[Trade]) -> dict:
    """O bloco gravado em `SimulationRun.hourMap`. Os abertos no fim (saída `end`) não
    contam: ainda não têm resultado."""
    zone = ZoneInfo(TIMEZONE)
    closed = [trade for trade in trades if trade.exit_reason != "end"]
    return {
        "timezone": TIMEZONE,
        "minTrades": MIN_TRADES,
        "entry": _grid(closed, lambda trade: trade.entry_time, zone),
        "exit": _grid(closed, lambda trade: trade.exit_time, zone),
    }
