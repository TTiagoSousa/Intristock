"""Horários → Hora × dia: as 6 melhores e as 6 piores combinações dia da semana + hora.

Os trades fechados agrupados pelo dia da semana (0 = segunda) e pela hora na hora de
Lisboa, uma vez pela entrada e outra pela saída. Só contam as combinações com
`MIN_TRADES` ou mais; ordenam-se pelo P&L médio. As melhores são as primeiras, da
melhor para baixo; as piores as últimas, da pior para cima, sem repetir uma melhor
(com menos de 12 combinações não aparece a mesma nas duas).
"""

from zoneinfo import ZoneInfo

from ..engine.models import Trade
from .hour_map import TIMEZONE, _slot

MIN_TRADES = 3
TOP = 6


def _ranking(trades: list[Trade], time_of, zone: ZoneInfo) -> dict:
    groups: dict[tuple[int, int], list[float]] = {}
    for trade in trades:
        groups.setdefault(_slot(time_of(trade), zone), []).append(trade.pnl)
    rows = [
        {"day": day, "hour": hour, "n": len(pnls), "avg": sum(pnls) / len(pnls), "total": sum(pnls)}
        for (day, hour), pnls in groups.items()
        if len(pnls) >= MIN_TRADES
    ]
    rows.sort(key=lambda row: (-row["avg"], row["day"], row["hour"]))
    best = rows[:TOP]
    worst = list(reversed(rows[len(best):]))[:TOP]
    return {"best": best, "worst": worst, "combinations": len(rows)}


def hour_ranking_block(trades: list[Trade]) -> dict:
    """O bloco gravado em `SimulationRun.hourRanking`. Os abertos no fim (saída `end`)
    não contam: ainda não têm resultado."""
    zone = ZoneInfo(TIMEZONE)
    closed = [trade for trade in trades if trade.exit_reason != "end"]
    return {
        "timezone": TIMEZONE,
        "minTrades": MIN_TRADES,
        "entry": _ranking(closed, lambda trade: trade.entry_time, zone),
        "exit": _ranking(closed, lambda trade: trade.exit_time, zone),
    }
