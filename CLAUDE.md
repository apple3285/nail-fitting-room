# 네일 피팅룸 작업 메모
빌드 없는 정적 사이트. 순서대로 불러온다: designs → tracker(손 인식) → render(손톱 그리기) → demo → app(화면). 파일을 고치면 index.html 의 `?v=` 숫자를 올린다. 확인은 `npm install && npm test` (Chrome 필요).

## 결정과 이유
- 사용자의 손 사진(얼굴 포함)은 저장소에 올리지 않는다.
