# Kampung Al-Falah Mapsite

React + Vite로 실행하는 Kampung Al-Falah 3D 동네 지도입니다. Three.js와 MapLibre를 사용하며 GPT Sites, ChatGPT 로그인, 외부 3D 모델 파일 없이 실행합니다.

## 실행

Node.js 22 이상을 권장합니다.

```sh
npm install
npm run dev -- --port 5419
```

브라우저에서 http://127.0.0.1:5419 를 엽니다.

```sh
npm test
npm run build
npm run preview
```

`dist/`를 일반 정적 웹 호스팅에 배포할 수 있습니다. 지도 타일과 날씨를 가져오려면 인터넷과 WebGL 지원이 필요합니다. Google Maps 전환은 아직 적용하지 않았습니다.

## 구조

| 파일                         | 역할                                                              |
| ---------------------------- | ----------------------------------------------------------------- |
| `src/main.jsx`               | React 진입점과 StrictMode                                         |
| `src/App.jsx`                | 앱 구성, 지도 엔진 생성·해제 수명주기                             |
| `src/components/`            | 사이드바, 헤더, 지도 화면, 상세창, 대화상자                       |
| `src/map/mountKampungMap.js` | MapLibre·Three.js 어댑터, 마스지드·주택·수목·내부 모델, 지도 조작 |
| `src/data.js`                | 중심 좌표, 범위, 시설 안내                                        |
| `src/residents.js`           | Notion 데이터 정규화, 동일 건물 가구 묶기, 통계                   |
| `src/style.css`              | 로고 기반 청록·녹색·금색 테마와 반응형 화면                       |
| `public/data/map.json`       | 공개 건물 윤곽, 공원, 주요 시설 데이터                            |
| `vite.config.js`             | React 플러그인과 개발 전용 로컬 주민 데이터 로더                  |

React가 화면 구조와 지도 엔진의 수명주기를 관리합니다. 지도 엔진은 WebGL 렌더러와 지도의 동적인 표시 영역을 담당합니다. 컴포넌트가 해제되면 요청·타이머·이벤트·애니메이션·WebGL 자원을 정리합니다.

## 주민 명단

실제 주민 이름·상세 주소는 저장소와 빌드 파일에 포함하지 않습니다. `local-data/`는 Git 제외 대상입니다.

이 컴퓨터에 기존 `local-data/kaf-residents.json`이 있으면 개발 서버에서 자동으로 읽습니다. 새로 클론한 저장소에서는 파일을 직접 추가하거나 지도 상단 `Warga KAF`의 JSON 가져오기를 사용하세요.

지원하는 Notion 형식:

```json
{
  "data_warga": [
    {
      "no": 1,
      "nama_keluarga": "Sample family",
      "alamat_lokasi": "검증된 건물 주소",
      "jumlah_anggota": 2,
      "alasan_pindah": null,
      "waktu_pindah": null,
      "coords": [126.914, 37.512]
    }
  ]
}
```

- `coords`는 선택 사항이며 [경도, 위도] 순서입니다. 좌표가 없는 가구는 목록에 유지하지만 지도 위치를 지어내지 않습니다.
- 같은 건물에 있는 가구는 하나의 핀에서 각각 선택합니다.
- 가구원 수·이주 사유·이주 시기를 표시하며 원본의 미기재 값도 유지합니다.
- 가져온 명단과 수동으로 확정한 위치는 해당 브라우저 localStorage에만 저장됩니다. 서버 업로드는 없습니다.
- 개발 전용 `/__local/kaf-residents`는 프로덕션 빌드에 없습니다. 배포된 앱에서 JSON을 가져와도 브라우저 안에서만 읽습니다.
- 실제 자료를 `public/`나 소스 파일에 넣거나 Git에 커밋하지 마세요.

## 지도 정확도

신길 1~4동과 영등포본동 주변을 포함한 사각형 범위를 사용하며 공식 행정 경계는 아닙니다. 도로·기본 지도는 OpenStreetMap이고 건물은 브이월드 GIS 공식 외곽과 대장 높이를 사용합니다. 높이가 없는 건물은 평면입니다. 입면·지붕·실내는 실측되지 않았으며, 마스지드 설명용 모형과 내부 데모는 실제 도면이 아닙니다. 연결선은 직선이며 도보 경로가 아닙니다.

계절과 시간은 서울 기준입니다. Open-Meteo 모델 기반 현재 날씨를 15분마다 갱신하고 연결 실패 시 미연결 상태를 표시합니다. 시설 운영 정보는 네이버 지도 링크에서 확인해야 합니다.

데이터 출처: 국토교통부 브이월드 GIS건물통합정보 (CC BY, 2026-10-09), © OpenStreetMap contributors (ODbL), OpenFreeMap / OpenMapTiles (2026-10-11 snapshot), Open-Meteo (CC BY 4.0). 마스지드 주소·좌표: https://halal-korea.com/place/345/

## 실측 근거 기반 모델

이제 KAF 주택과 마스지드의 임의 크기 모델은 기본적으로 꺼져 있습니다. `설명용 모형 보기 (실측 아님)` 체크박스로 기존 데모만 따로 볼 수 있습니다. 기본 건물은 브이월드 공식 GIS 외곽·대장 높이로 전환했습니다.

`src/map/surveyModels.js`는 출처가 있는 공식 GIS/측량 외곽과 양수 높이를 받아 Three.js로 건물 볼륨을 생성합니다. 높이가 0이거나 출처가 없으면 거절하고, 층수나 면적을 이용해 빠진 치수를 지어내지 않습니다. 공식 외곽 19,701개 중 양수 높이를 가진 6,938개는 3D로, 나머지 12,763개는 평면으로 표시합니다. 이는 현장 실측 입면 모델이 아닌 공식 외곽+대장 높이 볼륨입니다. 마스지드·AIM A동·Fahmi 건물의 대장 높이는 0이어서 3D 높이는 추가 확인이 필요합니다.

필요한 자료, 공식 다운로드 링크, 좌표계와 입력 형식은 [건물 치수 근거 안내](docs/BUILDING-MEASUREMENTS.md)를 참고하세요. 마스지드 내부는 여전히 데모이며, 실측 내부를 위해서는 별도의 도면·치수가 필요합니다.
