# Order Voice Announcer API Guide (AI-Readable Integration Spec)

> **Purpose**: Machine- and AI-friendly integration specification for triggering live Indonesian Text-to-Speech (Edge TTS) voice announcements with automatic background music ducking and working-hours hold scheduling in **Navidrome Studio**.

---

## 1. Base URL & Environments

All endpoints are exposed by `announcer-service` (`127.0.0.1:4536`) behind the Apache reverse proxy under `/announce-api/`.

| Environment | Base URL |
| :--- | :--- |
| **Production (MiniPC LAN)** | `http://192.168.100.125:8090/announce-api` |
| **Production (Cloudflare Tunnel)** | `https://<your-domain>/announce-api` *(e.g. `https://music.sevencols.com/announce-api`)* |
| **Local Development** | `http://music.test/announce-api` |

Authentication: **None required** (intended for trusted webhook callers or LAN services).

---

## 2. Quick Integration Rule for AI Agents

When generating webhook or order-notification code for this system:
1. Always send an HTTP **`POST` (JSON)** or **`GET` (query string)** request to **`/announce-api/notify`** whenever a new order is created — **you do NOT need to implement working-hours checks in the order app**.
2. `announcer-service` enforces the store schedule automatically (**Monday–Saturday, `08:00–16:30` `Asia/Jakarta`**):
   - **During working hours**: speaks immediately (`201 Created`).
   - **Outside working hours** (after `16:30`, before `08:00`, or anytime Sunday): persists the order in SQLite (`202 Accepted`, `status: "held_offhours"`) and releases it automatically at the next working-hours window (`08:00`).
   - **Morning Digest Rule (`<= 3` vs `> 3`)**: When `08:00` arrives (and the store browser tab is active), `1–3` held orders are spoken one by one; `4+` held orders are condensed into one summary (`"Selamat pagi, terdapat N order baru masuk di luar jam kerja. Silakan cek daftar pesanan."`).
3. Provide **either** `text` (custom sentence) **or** structured order fields (`customer`, `item`, `qty`).
4. Treat both **`201 Created`** and **`202 Accepted`** as successful API responses (`resp.ok === true`).
5. Never block checkout/order creation synchronously without a timeout (`3s–5s`).

---

## 3. Endpoints

### 3.1 `POST` or `GET` `/announce-api/notify`

#### Accepted Input Formats
- **`GET`**: URL query parameters (`?text=...` or `?customer=...&item=...&qty=...`)
- **`POST` (`application/json`)**: JSON request body *(recommended)*
- **`POST` (`application/x-www-form-urlencoded` / `multipart/form-data`)**: Form fields
- **`POST` with query string**: Fallback if body is empty

#### Parameters

| Field | Alias(es) | Type | Required | Default | Description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `text` | `message` | string | Conditional* | `""` | Exact sentence to speak. Overrides `customer`/`item`/`qty` when non-empty. Truncated to 500 chars. |
| `customer` | `nama` | string | Conditional* | `""` | Buyer/customer name used when `text` is omitted. |
| `item` | `product`, `produk` | string | Optional | `""` | Product or order summary used when `text` is omitted. |
| `qty` | `jumlah` | string \| number | Optional | `""` | Quantity label (e.g. `"50 pisis"` or `"50"`). Appended after `item`. |
| `voice` | — | string | Optional | `"id-ID-GadisNeural"` | Allowed values: `"id-ID-GadisNeural"` (female, Indonesian) or `"id-ID-ArdiNeural"` (male, Indonesian). Other values fall back to default. |
| `rate` | — | string | Optional | `"+0%"` | Edge TTS speech rate adjustment (e.g. `"-10%"`, `"+0%"`, `"+15%"`). |
| `chime` | — | boolean \| string | Optional | `true` | Plays a WebAudio bell chime before speaking. Pass `false`, `"false"`, `"0"`, or `"no"` to disable. |
| `force` | — | boolean \| string | Optional | `false` | If `true` (`"true"`, `"1"`, `"yes"`), bypasses working-hours hold and speaks immediately even at night/Sunday. |

*\*Text resolution rules:*
1. If `text` (or `message`) is non-empty → speak `text`.
2. Else if `customer` (`nama`) is present → `"Order Baru oleh <customer>"`, else `"Order Baru masuk"`.
3. If `item` (`product`/`produk`) or `qty` (`jumlah`) is present → append `", <item> <qty>"`.
4. If all of `text`, `message`, `customer`/`nama`, `item`/`product`/`produk`, `qty`/`jumlah` are empty → returns `400 Bad Request`.

#### Response (`201 Created` — Inside Working Hours or `force=true`)
```json
{
  "ok": true,
  "held": false,
  "status": "announced",
  "within_working_hours": true,
  "seq": 12,
  "id": "843c7cd7ef0548aebdf00881109b1003",
  "text": "Order Baru oleh Bapak Suryo, Kemeja Arema 50 pisis",
  "voice": "id-ID-GadisNeural",
  "chime": true,
  "held_digest": false,
  "audio_url": "/announce-api/audio/843c7cd7ef0548aebdf00881109b1003.mp3",
  "created_at": 1796362449.123
}
```

#### Response (`202 Accepted` — Outside Working Hours, Held for Morning)
```json
{
  "ok": true,
  "held": true,
  "status": "held_offhours",
  "held_count": 4,
  "text": "Order Baru oleh Bapak Suryo, Kemeja Arema 50 pisis",
  "voice": "id-ID-GadisNeural",
  "chime": true,
  "within_working_hours": false,
  "work_schedule": {
    "days": "Mon-Sat",
    "weekdays": [0, 1, 2, 3, 4, 5],
    "start": "08:00",
    "end": "16:30",
    "timezone": "Asia/Jakarta",
    "summary_threshold": 3
  }
}
```

#### Error Responses
- **`400 Bad Request`**: `{ "error": "text (or customer/item) is required" }`
- **`500 Internal Server Error`**: `{ "error": "Edge TTS failed: <reason>" }`

---

### 3.2 `GET /announce-api/health`

Returns service health, working-hours status, and current held queue count.

```json
{
  "ok": true,
  "default_voice": "id-ID-GadisNeural",
  "within_working_hours": true,
  "held_count": 0,
  "work_schedule": {
    "days": "Mon-Sat",
    "weekdays": [0, 1, 2, 3, 4, 5],
    "start": "08:00",
    "end": "16:30",
    "timezone": "Asia/Jakarta",
    "summary_threshold": 3
  }
}
```

---

### 3.3 `GET /announce-api/held`

Inspects orders currently held outside working hours (`Mon-Sat 08:00–16:30`).

```json
{
  "ok": true,
  "held_count": 1,
  "within_working_hours": false,
  "items": [
    {
      "id": 1,
      "text": "Order Baru oleh Bapak Suryo, Kemeja Arema 50 pisis",
      "voice": "id-ID-GadisNeural",
      "rate": "+0%",
      "chime": true,
      "created_at": 1796378000.5
    }
  ]
}
```

---

### 3.4 `GET /announce-api/events?since=<seq>` *(Internal Player Polling)*

Polled every **1500 ms** by Navidrome Studio (`useOrderAnnouncer.js`). Automatically triggers release of any `held_orders` when a poll arrives inside working hours (`Mon-Sat 08:00–16:30`).

---

### 3.5 `GET /announce-api/audio/<audio_id>.mp3`

Streams generated MP3 audio (`audio/mpeg`). Cached MP3 files are pruned **3600 seconds (1 hour)** after generation.

---

## 4. Implementation Examples

### cURL (`POST` JSON — Recommended)
```bash
curl -X POST "http://192.168.100.125:8090/announce-api/notify" \
  -H "Content-Type: application/json" \
  -d '{
    "customer": "Bapak Suryo",
    "item": "Kemeja Arema",
    "qty": "50 pisis",
    "voice": "id-ID-GadisNeural",
    "chime": true
  }'
```

### cURL (`GET` URL Query — Simple Webhook)
```bash
curl -G "http://192.168.100.125:8090/announce-api/notify" \
  --data-urlencode "text=Order Baru oleh Bapak Suryo, Kemeja Arema 50 pisis"
```

### JavaScript / Node.js (`fetch`)
```javascript
async function announceNewOrder({ customer, item, qty, force = false }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch('http://192.168.100.125:8090/announce-api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer,
        item,
        qty,
        voice: 'id-ID-GadisNeural',
        rate: '+0%',
        chime: true,
        force,
      }),
      signal: controller.signal,
    });
    // Both 201 (announced) and 202 (held_offhours) return ok: true
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}
```

### PHP / Laravel (`Http::timeout`)
```php
use Illuminate\Support\Facades\Http;

Http::timeout(5)->post('http://192.168.100.125:8090/announce-api/notify', [
    'customer' => $order->customer_name,
    'item'     => $order->product_name,
    'qty'      => $order->quantity . ' pisis',
    'voice'    => 'id-ID-GadisNeural',
    'chime'    => true,
]);
```

### Python (`requests`)
```python
import requests

requests.post(
    "http://192.168.100.125:8090/announce-api/notify",
    json={
        "customer": "Bapak Suryo",
        "item": "Kemeja Arema",
        "qty": "50 pisis",
        "voice": "id-ID-GadisNeural",
        "chime": True,
    },
    timeout=5,
)
```

---

## 5. Playback & Audio Ducking Behavior (Client Side)

1. **Open Browser Tab Required**: At least one Navidrome Studio browser tab must be open to hear audio (an inline toast notification is also displayed).
2. **Browser Autoplay Policy**: Browsers block unmuted `<audio>.play()` (`NotAllowedError`) until the user clicks or presses a key anywhere on the page. Blocked audio is buffered and played upon the next interaction.
3. **Automatic Music Ducking**:
   - Ramps music down over `250ms` to `max(0.02, min(currentVolume * 0.2, 0.12))`.
   - Plays bell chime (`523.25 Hz` → `659.25 Hz`) if `chime !== false`.
   - Speaks queued Edge TTS MP3(s) sequentially.
   - Ramps music volume back up over `350ms`.
4. **Fresh Page Load Filter**: On initial browser load, unplayed events older than **15 seconds** are skipped; held off-hours orders are synthesized and timestamped at morning release (`>= 08:00` when the browser polls `/events`), so they pass the freshness filter automatically.
5. **UI Manual Test Override**: Clicking the Test Voice button inside Navidrome Studio (`AnnouncerMenu.jsx`) passes `force: true` so admins can test audio even outside `08:00–16:30`.
