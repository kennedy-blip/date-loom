"""Wall-clock-first conversion with first-instant overlaps/first-valid-minute gaps."""
from datetime import datetime, timedelta, timezone
from functools import lru_cache
import math
import re
from zoneinfo import ZoneInfo, reset_tzpath
from importlib.metadata import version, PackageNotFoundError

try:
    TZDATA_VERSION = version('tzdata')
    reset_tzpath(())  # Prefer the deployed wheel over host-dependent system data.
    TZDATA_SOURCE = 'bundled tzdata'
except PackageNotFoundError:
    TZDATA_VERSION = None
    TZDATA_SOURCE = 'system zoneinfo (install requirements.txt for bundled data)'

UTC = timezone.utc
EPOCH = datetime(1970, 1, 1, tzinfo=UTC)
DAY = 86400000
MINUTE = 60000

@lru_cache(maxsize=256)
def zone(name):
    return ZoneInfo(name)

def stamp(value):
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        if not math.isfinite(value):
            raise ValueError('Invalid timestamp')
        return value
    if not isinstance(value, str):
        raise ValueError('Invalid timestamp')
    parsed = datetime.fromisoformat(value.replace('Z', '+00:00'))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=UTC)
    delta = parsed.astimezone(UTC) - EPOCH
    return delta.days * DAY + delta.seconds * 1000 + delta.microseconds // 1000

def instant(value):
    return EPOCH + timedelta(milliseconds=math.trunc(stamp(value)))

def iso(value):
    return instant(value).isoformat(timespec='milliseconds').replace('+00:00', 'Z')

def fields_of(date):
    return [date.year, date.month, date.day, date.hour, date.minute, date.second]

def parse_wall(value):
    match = re.fullmatch(r'(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?', str(value))
    if not match:
        raise ValueError('Expected a local YYYY-MM-DDTHH:mm[:ss] date')
    fields = [int(group or 0) for group in match.groups()]
    datetime(*fields)  # Strictly reject impossible local dates/times.
    return fields

def wall_fields(value, time_zone='UTC'):
    return fields_of(instant(value).astimezone(zone(time_zone)))

def wall_stamp(fields):
    return stamp(datetime(*fields, tzinfo=UTC).isoformat())

def wall_to_instant(local, time_zone='UTC'):
    fields = parse_wall(local) if isinstance(local, str) else local
    target = datetime(*fields)
    tz = zone(time_zone)
    def candidates(wall):
        out = []
        for fold in (0, 1):
            candidate = wall.replace(tzinfo=tz, fold=fold).astimezone(UTC)
            if candidate.astimezone(tz).replace(tzinfo=None) == wall:
                out.append(stamp(candidate.isoformat()))
        return out
    matches = candidates(target)
    if matches:
        return min(matches)
    for minute in range(1, 2881):
        matches = candidates(target.replace(second=0) + timedelta(minutes=minute))
        if matches:
            return min(matches)
    raise ValueError('Could not resolve local time')

def js_round(value, digits=6):
    scale = 10 ** digits
    return math.floor(value * scale + .5) / scale
