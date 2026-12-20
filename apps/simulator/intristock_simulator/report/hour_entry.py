"""Horários → Hora de entrada: uma linha por hora a que os trades abriram.

Os trades fechados agrupados pela hora (0 a 23, na hora de Lisboa, com a hora de verão) a
que abriram. Cada hora tem a sessão (`SESSIONS`, horas fixas de Lisboa), os trades, a % do
total, a win rate, quantos saíram no stop, o P&L somado, a expectancy (o P&L médio), a
duração média em velas da simulação e quantos abriu cada entrada da estratégia (a mais
frequente à parte). Uma hora sem trades fica com `n` 0 e o resto nulo. O ecrã só desenha:
os quatro gráficos (entradas empilhadas, P&L, win rate contra a média e duração) e a tabela,
esbatendo as horas com menos de `MIN_TRADES`.
"""

from zoneinfo import ZoneInfo

from ..engine.models import Trade
from .hour_map import TIMEZONE, _slot

HOURS = 24
# Abaixo disto a hora aparece esbatida: o valor é pouco fiável
MIN_TRADES = 5
# As sessões do mercado em horas de Lisboa: (nome, primeira hora, última hora)
SESSIONS = (
    ("asia", 0, 7),
    ("europe", 8, 13),
    ("overlap", 14, 16),
    ("us", 17, 21),
    ("night", 22, 23),
)


def _session(hour: int) -> str:
    return next(name for name, first, last in SESSIONS if first <= hour <= last)


def _row(hour: int, trades: list[Trade], total: int) -> dict:
    count = len(trades)
    row: dict = {"hour": hour, "session": _session(hour), "n": count}
    if not count:
        return row | {
            "pct": None,
            "win": None,
            "stops": None,
            "pnl": None,
            "expectancy": None,
            "bars": None,
            "byEntry": {},
            "topEntry": None,
        }
    pnl = sum(trade.pnl for trade in trades)
    bars = [trade.bars for trade in trades if trade.bars is not None]
    by_entry: dict[str, int] = {}
    for trade in trades:
        key = str(trade.entry_rule)
        by_entry[key] = by_entry.get(key, 0) + 1
    # A mais frequente; num empate, a primeira entrada da estratégia
    top = min(by_entry, key=lambda rule: (-by_entry[rule], int(rule)))
    return row | {
        "pct": count / total * 100,
        "win": sum(trade.pnl > 0 for trade in trades) / count * 100,
        "stops": sum(trade.exit_reason == "stop_loss" for trade in trades),
        "pnl": pnl,
        "expectancy": pnl / count,
        "bars": sum(bars) / len(bars) if bars else None,
        "byEntry": by_entry,
        "topEntry": int(top),
    }


def hour_entry_block(trades: list[Trade], strategy: dict) -> dict:
    """O bloco gravado em `SimulationRun.hourEntry`. Os abertos no fim (saída `end`) não
    contam: ainda não têm resultado. As entradas levam o nome que tinham na estratégia
    (vazio = o ecrã escreve «Entrada N»)."""
    zone = ZoneInfo(TIMEZONE)
    closed = [trade for trade in trades if trade.exit_reason != "end"]
    groups: list[list[Trade]] = [[] for _ in range(HOURS)]
    for trade in closed:
        groups[_slot(trade.entry_time, zone)[1]].append(trade)
    total = len(closed)
    used = sorted({trade.entry_rule for trade in closed})
    entries = strategy.get("entries") or []
    return {
        "timezone": TIMEZONE,
        "minTrades": MIN_TRADES,
        "total": total,
        "win": sum(trade.pnl > 0 for trade in closed) / total * 100 if total else None,
        "sessions": [{"name": name, "from": first, "to": last} for name, first, last in SESSIONS],
        "entries": [
            {
                "rule": rule,
                "name": (entries[rule - 1].get("name") or "").strip() if 0 < rule <= len(entries) else "",
            }
            for rule in used
        ],
        "hours": [_row(hour, group, total) for hour, group in enumerate(groups)],
    }
