# seomeoki-frontend

Vite, React, TypeScript 기반 프론트엔드

## 실행

Node 버전은 `.nvmrc`를 따른다

```bash
npm install
npm run dev
```

개발 서버는 `/api`와 `/oauth2` 요청을 `http://localhost:8080` 백엔드로 넘긴다

## 검사

```bash
npm run lint
npm test
npm run build
```

## 폴더

- `src/app`: 라우터, 공통 레이아웃, QueryClient, 오류 경계
- `src/pages/<화면이름>`: 주소 하나에 대응하는 화면. 지금은 자리 표시 화면이다
- `src/shared/ui`: 기본 구성 요소. 개발 서버의 `/dev/ui`에서 모든 상태를 볼 수 있다
- `src/shared/api`: API 호출 함수와 공통 응답 타입
- `src/shared/styles`: Figma 변수를 옮긴 디자인 토큰과 텍스트 스타일

색, 간격, 반경, 크기는 `src/shared/styles/tokens.css`의 CSS 변수를 쓰고 값을 직접 적지 않는다

## 운영 배포

main의 CI가 통과하면 `.github/workflows/deploy.yml`이 빌드 결과 `dist`를 홈 서버로 보낸다. 서버의 nginx 게이트웨이가 정적 파일과 API를 같은 주소로 묶으므로 API 주소 설정은 따로 없다. 서버 구성은 백엔드 저장소의 `deploy` 폴더에 있다
