# 손톱 인식 모델 (nailnet.bin)
손끝 주변 64×64 조각을 받아 32×32 손톱 지도를 내는 작은 신경망. 매개변수 8.8만 개, 파일 173KB.

- **학습 자료:** [vpapenko/nails-segmentation-dataset](https://github.com/vpapenko/nails-segmentation-dataset) 52장, 손톱 283개 (CC0 1.0). 사용자 사진은 쓰지 않았다.
- **보강:** 회전, 크기, 밝기, 색, 흐림, 노이즈. 이미 매니큐어를 바른 손톱도 알아보도록 손톱을 색, 두 색, 광택 줄, 반짝이로 물들인 조각을 50% 섞었다. 배경을 밝은 면이나 무늬로 바꾼 조각 40%, 옆으로 눌린 손톱 25%, 길고 끝이 좁은 손톱 40%도 섞는다(#14).

## 정확도 (학습에 쓰지 않은 촬영 묶음, 손톱 147개, 단위는 손톱 너비, 중앙값)
| | 관절로 짐작 | 손톱 인식 |
|---|---|---|
| 뿌리 위치 오차 | 0.23 | 0.04 |
| 좌우 오차 | 0.11 | 0.04 |
| 너비 오차 | 0.15 | 0.05 |

겹침 정도(IoU) 중앙값은 0.82 (#14 이전 0.81).

## 다시 만들기
1. 자료의 zip 을 `data/` 에 푼다 (`data/images`, `data/labels`). `pip install torch opencv-python-headless`, 저장소 루트에서 `npm install`.
2. `node geo.js data/images geo.json` : 지금 관절 방식의 추정값
3. `python train.py cv` : 촬영 묶음별 교차 검증, `python compare.py` : 위 표
4. `python train.py full && python export.py` : nailnet.bin 생성
