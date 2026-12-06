# VMOS Auto

Tool tự động đăng ký/duy trì pool account VMOS Cloud + API claim trial cho account có sẵn.

## API claim trial (mới)

Dùng cho tài khoản VMOS có sẵn (`email|password`) để tự login và claim trial.

### Chạy

```bash
npm install
API_KEY=your_key node api/claim-server.js
# hoặc
API_KEY=your_key npm run claim-api
```

Yêu cầu runtime: có Chromium/Chrome trên máy (`chromium`/`google-chrome`) và có display (hoặc Xvfb). Nếu login gặp captcha Aliyun, tool sẽ tự giải bằng solver có sẵn.

### Endpoints

- `GET /health` (không cần key)
- `POST /claim-trial` (cần `x-api-key` hoặc `?apikey=`)

Body hỗ trợ:

```json
{ "account": "email|password" }
```

hoặc

```json
{ "email": "user@example.com", "password": "your_password" }
```

hoặc batch:

```json
{ "accounts": ["a@x.com|pass1", "b@x.com|pass2"] }
```

Ví dụ:

```bash
curl -X POST http://localhost:3001/claim-trial \
  -H 'content-type: application/json' \
  -H 'x-api-key: your_key' \
  -d '{"account":"user@example.com|password123"}'
```

Response (thành công):

```json
{
  "ok": true,
  "email": "user@example.com",
  "claimed": true,
  "alreadyClaimed": false,
  "claimResult": { "code": 200, "data": { "...": "..." } }
}
```

Nếu tài khoản đã claim trước đó: `ok:true`, `alreadyClaimed:true`, `claimed:false`.

### Env

- `API_KEY` / `API_KEYS`: API key để gọi `/claim-trial`. **Mặc định `asynctas`** nếu không set.
- `PORT`: port server (mặc định `3001`)
- `CLAIM_MAX_ATTEMPTS`: số lần thử tối đa mỗi account khi lỗi (mặc định `3`)
- `CLAIM_RAM_PER_BROWSER_MB`: RAM dự kiến cho mỗi browser (mặc định `350`)
- `CLAIM_RAM_RESERVE_MB`: RAM dự trữ cho OS/server (mặc định `512`)
- `CLAIM_MAX_CONCURRENCY`: trần số browser chạy song song (mặc định `8`)
- `CLAIM_CONCURRENCY`: giới hạn cứng thêm (nếu set, lấy min với số tính theo RAM)
- `VMOS_BROWSER`: `chrome` (mặc định), `obscura`, hoặc `lightpanda`
- `BROWSER_PATH` / `OBSCURA_PATH` / `LIGHTPANDA_PATH`: đường dẫn browser binary
- `HEADLESS=0`: chạy headed. Mặc định **headless**.
- `WARP_ENABLED=true`: bật rotate WARP trước khi chạy

Hàng đợi tự động tính số browser song song theo RAM còn trống (`/proc/meminfo` → `MemAvailable`), mỗi request chiếm 1 slot và tự spawn browser riêng.

### Docker / Railway

```bash
docker build -f Dockerfile.claim -t vmos-claim .
docker run -p 3001:3001 -e API_KEY=asynctas vmos-claim
```

`railway.toml` đã cấu hình build bằng `Dockerfile.claim`, healthcheck `/health`.

## API pool có sẵn

- `npm run api` — API pool `/register` (lấy account từ DB)
- `npm run producer` — tạo account và lưu DB
- `npm start` — web UI local

## Ghi chú

- Tool này **không bypass captcha/risk gate**; khi gặp captcha sẽ dùng solver Aliyun tích hợp.
- Claim trial dùng flow web VMOS (`login -> new-user-benefits -> claimTrial`).

## Giảm RAM khi claim

Số đo thực tế trên máy này (tổng RSS node + Chromium + Xvfb, peak):

| Cấu hình | Peak RAM |
|---|---|
| Chrome for Testing mặc định | ~1.3 GB |
| `chrome-headless-shell` | ~760 MB |
| headless-shell + `--single-process --no-zygote` | ~440 MB |
| thêm `--blink-settings=imagesEnabled=false --js-flags=--max-old-space-size=48` | ~380 MB |
| Lightpanda (`VMOS_BROWSER=lightpanda`) | ~180 MB (login OK, captcha claim lỗi) |
| Obscura (`VMOS_BROWSER=obscura`) | ~160 MB (login OK, captcha claim chưa ổn định) |
| BrowserOxide (MCP) | ~135 MB (VMOS chỉ render thin-shell, không dùng được) |

Ví dụ cấu hình nhẹ:

```bash
export BROWSER_PATH=/opt/pw-browsers/chrome-headless-shell/linux-158.0.8127.107/chrome-headless-shell-linux64/chrome-headless-shell
export VMOS_CHROME_ARGS="--single-process --no-zygote --disable-gpu --renderer-process-limit=1 --disable-background-networking --disable-sync --mute-audio --hide-scrollbars --blink-settings=imagesEnabled=false --js-flags=--max-old-space-size=48"
npm run claim-api
```

### Lightpanda (siêu nhẹ)

[Lightpanda](https://github.com/lightpanda-io/browser) là browser headless viết bằng Zig, không cần Xvfb:

```bash
curl -sSL -o /opt/lightpanda/lightpanda https://github.com/lightpanda-io/browser/releases/download/1.0.7/lightpanda-x86_64-linux
chmod +x /opt/lightpanda/lightpanda

export VMOS_BROWSER=lightpanda
export LIGHTPANDA_PATH=/opt/lightpanda/lightpanda
npm run claim-api
```

Đã test thực tế:
- **Lightpanda**: login password + mở trang benefits OK ở ~180 MB, nhưng captcha claim không pass ổn định (slider refresh lỗi).
- **Obscura** (`VMOS_BROWSER=obscura`, binary `/opt/obscura/obscura` bản `-stealth` có render, chạy `--stealth`): login OK ~160 MB. Captcha có lúc pass (giải slider thành công) nhưng VMOS không bắn request `claimTrial` sau đó; có lúc popup captcha không render slider. Không phải do thiếu bản stealth.

Vì vậy mặc định vẫn là **Chrome** cho claim; chỉ dùng Lightpanda/Obscura khi cần tiết kiệm RAM và chấp nhận rủi ro captcha.

Lưu ý:
- `imagesEnabled=false` có thể làm captcha không hiển thị/hỏng khi claim cần captcha; nếu gặp lỗi captcha, bỏ flag này.
- Muốn dưới ~200 MB thì phải bỏ hẳn trình duyệt (API-only). Login bằng API đã hoạt động (`POST /vcpcloud/api/user/login` với `password` md5), nhưng `claimTrial` cần signature/captcha token nên chưa làm được thuần HTTP.
