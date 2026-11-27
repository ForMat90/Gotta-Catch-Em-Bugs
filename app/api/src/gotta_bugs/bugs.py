"""The planted bugs, all in one place.

With BUG_MODE=false the game behaves as documented in docs/SPECIFICHE.md.
With BUG_MODE=true every planted bug is switched on (or only those listed in BUGS).
Three bugs per team, each one living in that team's two menus. Login has none.
The names are public hints; what each one breaks is the teams' job to find.
"""

from __future__ import annotations

from .config import get_settings

# Team Robot Framework - Bugdex + Caccia (found through the API rules)
ROBOT_BUGS = ("type-chart", "catch-attempts", "encounter-ownership")
# Team k6 + JMeter - Leggendario + Classifica (found only under load)
PERFORMANCE_BUGS = ("legendary-race", "leaderboard-slowdown", "leaderboard-overload")
# Team Playwright - Team + Sfide (found only in the web page: the API is correct)
WEB_BUGS = ("hp-display", "challenge-double-submit", "challenge-winner-view")

SERVER_BUGS = ROBOT_BUGS + PERFORMANCE_BUGS
ALL_BUGS = SERVER_BUGS + WEB_BUGS


def active_bugs() -> list[str]:
    settings = get_settings()
    if not settings.bug_mode:
        return []
    if settings.bugs:
        return [b for b in ALL_BUGS if b in settings.bugs]
    return list(ALL_BUGS)


def is_on(name: str) -> bool:
    return name in active_bugs()
