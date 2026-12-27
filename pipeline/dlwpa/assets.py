"""Hero and item reference data from the assets API, cached to data/assets."""
import json
import requests
from . import config as C


def refresh():
    C.ASSETS.mkdir(parents=True, exist_ok=True)
    for name in ("heroes", "items", "ranks"):
        r = requests.get(f"{C.API}/v1/assets/{name}", headers=C.UA, timeout=120)
        r.raise_for_status()
        (C.ASSETS / f"{name}.json").write_text(r.text, encoding="utf-8")
    r = requests.get(f"{C.API}/v2/patches", headers=C.UA, timeout=120)
    if r.ok:
        (C.ASSETS / "patches.json").write_text(r.text, encoding="utf-8")


def _load(name):
    p = C.ASSETS / f"{name}.json"
    if not p.exists():
        refresh()
    return json.loads(p.read_text(encoding="utf-8"))


def heroes():
    """Playable heroes sorted by id: id, name, portrait, card and background art, plus the game's own
    short description fields for the hero page."""
    out = []
    for h in _load("heroes"):
        if h.get("player_selectable") and not h.get("disabled"):
            im = h.get("images") or {}
            d = h.get("description") or {}
            st = h.get("starting_stats") or {}
            val = lambda k: (st.get(k) or {}).get("value")
            out.append({"id": h["id"], "name": h["name"],
                        "img": im.get("icon_image_small_webp") or im.get("icon_image_small") or "",
                        "card": im.get("icon_hero_card_webp") or im.get("icon_hero_card") or "",
                        "bg": im.get("background_image_webp") or im.get("background_image") or "",
                        "role": (d.get("role") or "").strip(), "playstyle": (d.get("playstyle") or "").strip(),
                        "type": h.get("hero_type") or "", "tags": h.get("tags") or [], "gun": h.get("gun_tag") or "",
                        "complexity": h.get("complexity"), "color": (h.get("colors") or {}).get("style_hex") or "",
                        "health": val("max_health"), "speed": val("max_move_speed")})
    return sorted(out, key=lambda h: h["id"])


def items():
    """Shop items in tiers 1-4: {id: {id, name, tier, cost, slot, img, active}}."""
    out = {}
    for i in _load("items"):
        if i.get("type") != "upgrade" or not i.get("shopable") or i.get("disabled"):
            continue
        tier = i.get("item_tier")
        if tier not in C.TIERS or str(i.get("name", "")).startswith("upgrade_"):
            continue  # no display name = internal or seasonal event item
        out[i["id"]] = {"id": i["id"], "name": i["name"], "tier": tier, "cost": C.TIERS[tier],
                        "slot": i.get("item_slot_type") or "", "active": bool(i.get("is_active_item")),
                        "img": i.get("shop_image_webp") or i.get("image_webp") or ""}
    return out


def patches():
    try:
        return [{"title": p.get("title"), "date": p.get("pub_date"), "link": p.get("link")}
                for p in _load("patches")][:10]
    except Exception:
        return []
