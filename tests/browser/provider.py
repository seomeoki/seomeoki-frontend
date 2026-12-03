"""격리된 러너에서만 동작하는 네이버 OAuth 응답."""

import json
import secrets
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlencode, urlsplit


CALLBACK = "http://127.0.0.1:4173/api/v1/auth/oauth2/code/naver"


class Provider(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def log_request(self, code="-", size="-"):
        print(f"OAuth {self.command} {urlsplit(self.path).path} {code}", flush=True)

    def json(self, payload):
        body = json.dumps(payload).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path == "/authorize":
            fields = parse_qs(url.query)
            if fields.get("redirect_uri") != [CALLBACK] or not fields.get("state"):
                return self.send_error(400)
            code = secrets.token_urlsafe(20)
            self.server.codes[code] = fields["state"][0]
            self.send_response(302)
            self.send_header("Location", CALLBACK + "?" + urlencode({"code": code, "state": fields["state"][0]}))
            self.end_headers()
        elif url.path == "/me" and self.headers.get("Authorization") == "Bearer " + self.server.token:
            self.json({"resultcode": "00", "response": {"id": "browser-member", "nickname": "검증회원"}})
        else:
            self.send_error(404)

    def do_POST(self):
        fields = parse_qs(self.rfile.read(int(self.headers.get("Content-Length", 0))).decode())
        code = fields.get("code", [""])[0]
        if self.path != "/token" or code not in self.server.codes or fields.get("state") != [self.server.codes.pop(code)]:
            return self.send_error(400)
        self.json({"access_token": self.server.token, "token_type": "bearer", "expires_in": 600})


if __name__ == "__main__":
    with HTTPServer(("127.0.0.1", 8090), Provider) as server:
        server.codes = {}
        server.token = secrets.token_urlsafe(32)
        server.serve_forever()
