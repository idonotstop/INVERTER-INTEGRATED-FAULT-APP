// ACS800 표준 제어 프로그램 7.x 고장·경고 데이터
// 근거: ABB Firmware Manual 3AFE64527592 REV L (2011-08-25), 232~247쪽을 한국어로 요약
//
// 항목 형식
//   name   패널에 뜨는 이름. xx = 인버터 모듈 번호(1~12), y = 상(U, V, W)
//   code   괄호 안 4자리 코드 (필드버스 코드). 없으면 ''
//   ko     한글 이름
//   cause  원인
//   steps  점검 순서
//   word   상태 워드 비트. 없으면 ''
//   params 관련 파라미터
//   page   매뉴얼 쪽수
//   kw     검색용 낱말
//   note   앱이 덧붙인 안내 (매뉴얼 내용이 아님)
//   info   true = 이상이 아니라 진행 상태를 알리는 메시지
(function (root) {
  'use strict';

  const INSULATION_NOTE = '절연저항은 모터 케이블을 인버터에서 분리한 뒤 측정하세요. 연결한 채 메거를 걸면 인버터가 손상될 수 있습니다.';

  const S = {
    igbtTemp: ['주위 온도 등 설치 환경을 확인', '냉각 공기 흐름과 팬 동작을 확인', '방열판 핀에 먼지가 쌓였는지 확인', '모터 용량이 인버터 용량에 맞는지 확인'],
    analog: ['아날로그 입력 신호의 크기를 확인', '제어 배선의 단선과 접촉 불량을 확인', '고장 기능 파라미터 30.01 설정을 확인'],
    comm: ['필드버스 통신 상태를 확인', '그룹 51(필드버스 어댑터) 또는 그룹 52(표준 Modbus) 설정을 확인', '고장 기능 파라미터 30.18, 30.19를 확인', '통신 케이블 연결을 확인', '상위 마스터(PLC 등)가 통신 가능한 상태인지 확인'],
    earth: ['모터 케이블에 역률 개선 콘덴서나 서지 흡수기가 달려 있지 않은지 확인', '모터와 모터 케이블의 절연저항을 측정해 지락을 확인', '지락이 없으면 ABB에 문의'],
    encCable: ['펄스 엔코더와 배선을 확인', '엔코더 인터페이스 모듈과 배선을 확인'],
    encErr: ['펄스 엔코더와 배선을 확인', '엔코더 인터페이스 모듈과 배선을 확인', '파라미터 그룹 50 설정을 확인'],
    choke: ['인버터를 정지하고 식힘', '주위 온도를 확인', '팬 회전 방향과 공기 흐름을 확인'],
    invTemp: ['주위 온도를 확인. 40°C를 넘으면 부하 전류가 감소 정격 이내인지 하드웨어 매뉴얼로 확인', '주위 온도 설정(95.10)이 맞는지 확인', '모듈 냉각 공기 흐름과 팬 동작을 확인', '캐비닛형은 흡기 필터를 확인하고 필요하면 교체', '직접 캐비닛에 설치한 모듈은 더운 공기가 되돌아오지 않게 차단판이 있는지 확인', '캐비닛 내부와 방열판의 먼지를 확인하고 청소'],
    modBoard: ['인버터 팬을 확인', '주위 온도를 확인'],
    modChoke: ['인버터 팬을 확인', '주위 온도를 확인', '수냉 계통을 확인'],
    ppcc: ['광케이블을 확인. 프레임 R2~R6은 광케이블이 아닌 전기 접속이므로 해당 연결부를 확인', 'RMIO 보드를 외부 전원으로 쓰면 그 전원이 켜져 있는지 확인 (16.09)', '신호 03.19를 확인하고, 켜진 고장이 있으면 ABB에 문의'],
    ppccX: ['해당 모듈의 INT 보드와 PBU 분기 유닛 사이 연결을 확인 (모듈 1은 PBU INT1에 연결)', '신호 03.19를 확인하고, 켜진 고장이 있으면 ABB에 문의'],
    motorTemp: ['모터 정격과 부하를 확인', '초기 설정값(그룹 99)을 확인', '고장 기능 파라미터 30.04~30.09를 확인'],
    thermistor: ['모터 정격과 부하를 확인', '초기 설정값(그룹 99)을 확인', 'DI6에 연결된 서미스터 배선을 확인'],
    tempDif: ['냉각 팬을 확인하고 이상이 있으면 교체', '공기 필터를 확인'],
    brakeAck: ['파라미터 그룹 42(브레이크 제어) 설정을 확인', '브레이크 확인 신호의 배선을 확인'],
    chopperLimits: ['과부하 보호 설정(그룹 27)을 확인', '제동 주기가 허용 범위 안인지 확인'],
    overcurrent: ['모터 부하를 확인', '가속 시간이 너무 짧지 않은지 확인', '모터와 모터 케이블을 상 순서까지 확인', '엔코더 케이블을 상 순서까지 확인', '모터 케이블에 역률 개선 콘덴서나 서지 흡수기가 달려 있지 않은지 확인'],
  };

  const TEMP_DIF_CAUSE = '병렬 인버터 모듈 사이의 온도 차이가 큼. 모듈 사이 전류가 고르게 나뉘지 않을 때 등에 생김. 차이가 15°C면 경고, 20°C면 고장.';

  const fault = [
    { name: 'ACS800 TEMP', code: '4210', ko: '인버터 과열 (IGBT)', cause: 'IGBT 온도가 너무 높음. 표시값 100%에서 트립.', steps: S.igbtTemp, word: '3.05 FW1 bit 3', params: [], page: 240, kw: ['과열', '온도', '팬', '방열판'] },
    { name: 'ACS TEMP xx y', code: '4210', ko: '병렬 모듈 과열', cause: '병렬 인버터 모듈 중 하나의 내부 온도가 너무 높음.', steps: S.igbtTemp, word: '3.05 FW1 bit 3, 4.01', params: [], page: 240, kw: ['과열', '온도', '팬', '방열판'] },
    { name: 'AI < MIN FUNC', code: '8110', ko: '아날로그 입력 신호 부족', cause: '아날로그 제어 신호가 최소 허용값보다 낮음. 신호 레벨이 틀렸거나 제어 배선에 이상이 있음.', steps: S.analog, word: '3.06 FW2 bit 10', params: ['30.01'], page: 240, kw: ['4-20mA', '단선', '아날로그', '지령'] },
    { name: 'AD [message]', code: '', ko: '적응 프로그램 메시지', cause: '적응 프로그램(Adaptive Program)의 EVENT 블록이 만든 메시지. 문구는 현장 프로그램마다 다름.', steps: ['적응 프로그램 문서를 보거나 작성자에게 문의'], word: '', params: [], page: 240, kw: ['어댑티브', '사용자 프로그램'] },
    { name: 'BACKUP ERROR', code: 'FFA2', ko: '파라미터 백업 복원 실패', cause: 'PC에 저장한 파라미터 백업을 복원하지 못함.', steps: ['복원을 다시 시도', '연결 상태를 확인', '백업 파라미터가 이 인버터와 호환되는지 확인'], word: '', params: [], page: 240, kw: ['복원', '파라미터'] },
    { name: 'BC OVERHEAT', code: '7114', ko: '제동 초퍼 과부하', cause: '제동 초퍼에 과부하가 걸림.', steps: ['초퍼를 식힘', ...S.chopperLimits, '공급 교류 전압이 너무 높지 않은지 확인'], word: '3.17 FW5 bit 4', params: ['그룹 27'], page: 240, kw: ['과열', '브레이크', '제동', '회생'] },
    { name: 'BC SHORT CIR', code: '7113', ko: '제동 초퍼 단락', cause: '제동 초퍼의 IGBT가 단락됨.', steps: ['제동 초퍼를 교체', '제동 저항이 연결되어 있고 손상되지 않았는지 확인'], word: '3.17 FW5 bit 2', params: [], page: 240, kw: ['쇼트', '브레이크', '제동'] },
    { name: 'BRAKE ACKN', code: 'FF74', ko: '브레이크 확인 신호 이상', cause: '기계 브레이크의 확인 신호가 예상한 상태와 다름.', steps: S.brakeAck, word: '3.15 FW4 bit 3', params: ['그룹 42'], page: 240, kw: ['기계 브레이크', '제동'] },
    { name: 'BR BROKEN', code: '7110', ko: '제동 저항 단선·손상', cause: '제동 저항이 연결되지 않았거나 손상됨. 저항값이 규격보다 너무 커도 발생.', steps: ['제동 저항과 연결부를 확인', '저항값이 하드웨어 매뉴얼의 규격에 맞는지 확인'], word: '3.17 FW5 bit 0', params: [], page: 240, kw: ['브레이크', '제동', '단선'] },
    { name: 'BR OVERHEAT', code: '7112', ko: '제동 저항 과부하', cause: '제동 저항에 과부하가 걸림.', steps: ['저항을 식힘', ...S.chopperLimits, '공급 교류 전압이 너무 높지 않은지 확인'], word: '3.17 FW5 bit 3', params: ['그룹 27'], page: 241, kw: ['과열', '브레이크', '제동', '회생'] },
    { name: 'BR WIRING', code: '7111', ko: '제동 저항 오결선', cause: '제동 저항의 연결이 잘못됨.', steps: ['저항 연결을 확인', '제동 저항이 손상되지 않았는지 확인'], word: '3.17 FW5 bit 1', params: [], page: 241, kw: ['브레이크', '제동', '배선'] },
    { name: 'CHOKE OTEMP', code: 'FF82', ko: '출력 필터 과열', cause: '출력 필터 온도가 너무 높음. 승압형 드라이브에서만 감시함.', steps: ['인버터를 식힘', '주위 온도를 확인', '필터 팬의 회전 방향과 공기 흐름을 확인'], word: '', params: [], page: 241, kw: ['과열', '온도', '초크', '리액터'] },
    { name: 'COMM MODULE', code: '7510', ko: '필드버스 통신 두절', cause: '인버터와 마스터 사이의 주기 통신이 끊김.', steps: S.comm, word: '3.06 FW2 bit 12', params: ['30.18', '30.19', '그룹 51', '그룹 52'], page: 241, kw: ['통신', 'PLC', 'Profibus', 'Modbus', '통신 이상'] },
    { name: 'CTRL B TEMP', code: '4110', ko: '제어 보드 과열', cause: '제어 보드 온도가 88°C를 넘음.', steps: ['주위 온도 등 설치 환경을 확인', '냉각 공기 흐름을 확인', '주 냉각 팬과 보조 냉각 팬을 확인'], word: '3.06 FW2 bit 7', params: [], page: 241, kw: ['과열', '온도', 'RMIO', '팬'] },
    { name: 'CURR MEAS', code: '2211', ko: '출력 전류 측정 이상', cause: '출력 전류를 재는 변류기(CT)에 이상이 있음.', steps: ['INT 보드(주회로 인터페이스 보드)로 가는 변류기 연결을 확인'], word: '', params: [], page: 241, kw: ['CT', '변류기', '전류 센서'] },
    { name: 'CUR UNBAL xx', code: '2330', ko: '병렬 모듈 출력 전류 불평형', cause: '병렬 인버터 모듈의 출력 전류가 크게 불평형임. 지락, 모터, 모터 케이블 같은 외부 이상이나 인버터 내부 부품 손상이 원인.', steps: S.earth, word: '3.05 FW1 bit 4, 4.01', params: ['30.17'], page: 241, kw: ['지락', '누전', '접지', '불평형'], note: INSULATION_NOTE },
    { name: 'DC HIGH RUSH', code: 'FF80', ko: '공급 전압 과다', cause: '공급 전압이 너무 높음. 정격 전압(415, 500, 690 V)의 124%를 넘으면 모터 속도가 트립 수준(정격 속도의 40%)까지 급상승함.', steps: ['공급 전압, 인버터 정격 전압, 허용 전압 범위를 비교해 확인'], word: '', params: [], page: 241, kw: ['과전압', '입력 전압'] },
    { name: 'DC OVERVOLT', code: '3210', ko: '직류 과전압', cause: '중간 회로 직류 전압이 너무 높음. 트립 기준은 400 V급 728 V DC, 500 V급 877 V DC, 690 V급 1210 V DC.', steps: ['과전압 제어기가 켜져 있는지 확인 (20.05)', '공급 전압에 지속적이거나 순간적인 과전압이 있는지 확인', '제동 초퍼와 제동 저항을 쓰면 상태를 확인', '감속 시간이 너무 짧지 않은지 확인', '적용할 수 있으면 프리런 정지를 사용', '필요하면 제동 초퍼와 제동 저항을 추가 설치'], word: '3.05 FW1 bit 2', params: ['20.05'], page: 242, kw: ['과전압', 'DC 링크', '회생', '감속', 'OV'] },
    { name: 'DC UNDERVOLT', code: '3220', ko: '직류 부족전압', cause: '중간 회로 직류 전압이 부족함. 전원 결상, 퓨즈 끊어짐, 정류기 내부 이상이 원인. 트립 기준은 400·500 V급 307 V DC, 690 V급 425 V DC.', steps: ['주전원과 퓨즈를 확인'], word: '3.06 FW2 bit 2', params: [], page: 242, kw: ['저전압', '부족 전압', '결상', '퓨즈', '정전', 'UV'] },
    { name: 'EARTH FAULT', code: '2330', ko: '지락', cause: '부하 불평형을 감지함. 대개 모터나 모터 케이블의 지락이 원인.', steps: S.earth, word: '3.05 FW1 bit 4', params: ['30.17'], page: 242, kw: ['누전', '접지', '절연', '불평형'], note: INSULATION_NOTE },
    { name: 'ENC CABLE', code: '7310', ko: '엔코더 상 신호 없음', cause: '펄스 엔코더의 상 신호가 들어오지 않음.', steps: S.encCable, word: '3.33 FW6 bit 2', params: ['50.07'], page: 242, kw: ['엔코더', '인코더', 'PG', '단선'] },
    { name: 'ENCODER A<>B', code: '7302', ko: '엔코더 A·B상 바뀜', cause: '펄스 엔코더의 A상과 B상이 서로 바뀌어 연결됨.', steps: ['엔코더 A상과 B상 연결을 서로 바꿈'], word: '', params: [], page: 242, kw: ['엔코더', '인코더', 'PG', '오결선'] },
    { name: 'ENCODER ERR', code: '7301', ko: '엔코더 통신 이상', cause: '엔코더와 인터페이스 모듈 사이, 또는 모듈과 인버터 사이의 통신에 이상이 있음.', steps: S.encErr, word: '3.06 FW2 bit 5', params: ['그룹 50'], page: 242, kw: ['엔코더', '인코더', 'PG'] },
    { name: 'EXTERNAL FLT', code: '9000', ko: '외부 고장', cause: '디지털 입력으로 연결된 외부 장치가 고장 신호를 보냄.', steps: ['외부 장치에 고장이 있는지 확인', '파라미터 30.03(외부 고장) 설정을 확인'], word: '3.06 FW2 bit 8', params: ['30.03'], page: 242, kw: ['외부', '인터록', 'DI'] },
    { name: 'FORCED TRIP', code: 'FF8F', ko: '통신에 의한 강제 트립', cause: 'Generic Drive 통신 프로파일로 트립 명령이 들어옴.', steps: ['해당 통신 모듈의 매뉴얼을 확인'], word: '', params: [], page: 243, kw: ['통신', '강제'] },
    { name: 'GD DISABLED', code: 'FF53', ko: '게이트 전원 차단 (AGPS)', cause: '운전 중에 병렬 R8i 모듈의 AGPS 전원이 꺼짐.', steps: ['예기치 않은 기동 방지 회로를 확인', '해당 R8i 모듈의 AGPS 보드를 교체'], word: '', params: [], page: 243, kw: ['게이트 드라이버', 'R8i', 'AGPS'] },
    { name: 'ID RUN FAIL', code: 'FF84', ko: '모터 식별 운전 실패', cause: '모터 식별 운전(ID Run)이 정상적으로 끝나지 않음.', steps: ['최대 속도(20.02)가 모터 정격 속도(99.08)의 80% 이상인지 확인'], word: '', params: ['20.02', '99.08'], page: 243, kw: ['오토튜닝', '식별', '튜닝'] },
    { name: 'IN CHOKE TEMP', code: 'FF81', ko: '입력 초크 과열', cause: '입력 초크(리액터) 온도가 너무 높음.', steps: S.choke, word: '3.17 FW5 bit 5', params: [], page: 243, kw: ['과열', '온도', '리액터', '팬'] },
    { name: 'INT CONFIG', code: '5410', ko: '인버터 모듈 수 불일치', cause: '감지한 인버터 모듈 수가 원래 구성과 다름.', steps: ['신호 04.01에서 인버터 상태를 확인', 'APBU와 인버터 모듈 사이 광케이블을 확인', '감소 운전(Reduced Run)을 쓰면 고장 모듈을 주회로에서 분리하고 남은 모듈 수를 95.03에 입력한 뒤 리셋'], word: '3.17 FW5 bit 10', params: ['95.03'], page: 243, kw: ['병렬', '광케이블', 'APBU'] },
    { name: 'INV DISABLED', code: '3200', ko: 'DC 스위치 열림', cause: '운전 중이거나 기동 명령을 준 때에 옵션 DC 스위치가 열림.', steps: ['DC 스위치를 닫음', 'AFSC-0x 퓨즈 스위치 제어기를 확인'], word: '3.17 FW5 bit 7', params: [], page: 243, kw: ['직류 스위치', 'AFSC'] },
    { name: 'INV OVERTEMP', code: '4290', ko: '컨버터 모듈 과열', cause: '컨버터 모듈 온도가 너무 높음.', steps: [...S.invTemp, '조치 후 모듈이 식으면 리셋하고 다시 기동'], word: '3.17 FW5 bit 13', params: ['95.10'], page: 243, kw: ['과열', '온도', '필터', '팬', '먼지'] },
    { name: 'I/O COMM ERR', code: '7000', ko: '제어 보드 CH1 통신 이상', cause: '제어 보드의 CH1 채널 통신에 오류가 있음. 전자파 간섭도 원인이 됨.', steps: ['CH1의 광케이블 연결을 확인', 'CH1에 연결된 I/O 모듈을 모두 확인', '접지가 제대로 됐는지, 가까이에 노이즈가 큰 기기가 있는지 확인'], word: '3.06 FW2 bit 6', params: [], page: 244, kw: ['IO', '통신', '노이즈', '광케이블'] },
    { name: 'LINE CONV', code: 'FF51', ko: '전원측 컨버터 고장', cause: '전원측 컨버터에서 고장이 발생함.', steps: ['패널을 모터측 제어 보드에서 전원측 컨버터 제어 보드로 옮겨 연결', '표시된 고장을 전원측 컨버터 매뉴얼에서 확인'], word: '', params: [], page: 244, kw: ['라인 컨버터', '회생 컨버터', 'LCU', 'ISU'] },
    { name: 'MOD BOARD T', code: 'FF88', ko: '모듈 AINT 보드 과열', cause: '인버터 모듈의 AINT 보드 온도가 너무 높음.', steps: S.modBoard, word: '', params: [], page: 244, kw: ['과열', '온도', 'AINT', '팬'] },
    { name: 'MOD CHOKE T', code: 'FF89', ko: '수냉 모듈 초크 과열', cause: '수냉식 R8i 인버터 모듈의 초크 온도가 너무 높음.', steps: S.modChoke, word: '', params: [], page: 244, kw: ['과열', '온도', '수냉', 'R8i'] },
    { name: 'MOTOR PHASE', code: 'FF56', ko: '모터 결상', cause: '모터 한 상이 끊김. 모터, 모터 케이블, 열동 계전기, 인버터 내부 이상이 원인.', steps: ['모터와 모터 케이블을 확인', '열동 계전기를 쓰면 상태를 확인', '고장 기능 파라미터 30.16을 확인'], word: '3.06 FW2 bit 15', params: ['30.16'], page: 244, kw: ['결상', '단선', '출력 결상', 'THR'], note: '매뉴얼은 30.16으로 이 보호를 끄는 방법도 적고 있습니다. 실제 결상이 아닌 것을 확인하기 전에는 끄지 마세요.' },
    { name: 'MOTOR STALL', code: '7121', ko: '모터 스톨 (구속)', cause: '모터가 스톨 영역에서 운전 중임. 과부하나 모터 출력 부족 등이 원인.', steps: ['모터 부하와 인버터 정격을 확인', '고장 기능 파라미터 30.10~30.12를 확인'], word: '3.06 FW2 bit 14', params: ['30.10~30.12'], page: 244, kw: ['구속', '과부하', '걸림'] },
    { name: 'MOTOR TEMP', code: '4310', ko: '모터 과열 (추정)', cause: '모터 온도가 높거나 높은 것으로 계산됨. 과부하, 모터 출력 부족, 냉각 불량, 잘못된 초기 설정값이 원인.', steps: S.motorTemp, word: '3.05 FW1 bit 6', params: ['30.04~30.09'], page: 244, kw: ['과열', '온도', '과부하', 'OL'] },
    { name: 'MOTOR 1 TEMP', code: '4312', ko: '모터 1 측정 온도 초과', cause: '측정한 모터 1 온도가 고장 한계(35.03)를 넘음.', steps: ['고장 한계값을 확인', '모터를 식히고 냉각 팬과 냉각 표면을 점검·청소'], word: '3.15 FW4 bit 1', params: ['35.03'], page: 244, kw: ['과열', 'PT100', 'PTC'] },
    { name: 'MOTOR 2 TEMP', code: '4313', ko: '모터 2 측정 온도 초과', cause: '측정한 모터 2 온도가 고장 한계(35.06)를 넘음.', steps: ['고장 한계값을 확인', '모터를 식히고 냉각 팬과 냉각 표면을 점검·청소'], word: '3.15 FW4 bit 2', params: ['35.06'], page: 244, kw: ['과열', 'PT100', 'PTC'] },
    { name: 'NO MOT DATA', code: 'FF52', ko: '모터 데이터 없음·불일치', cause: '모터 데이터를 입력하지 않았거나 인버터 데이터와 맞지 않음.', steps: ['모터 데이터 파라미터 99.04~99.09를 확인'], word: '3.06 FW2 bit 1', params: ['99.04~99.09'], page: 244, kw: ['명판', '모터 정수', '초기 설정'] },
    { name: 'OVERCURR xx', code: '2310', ko: '병렬 모듈 과전류', cause: '병렬 인버터 모듈 중 하나에서 과전류가 발생함.', steps: [...S.overcurrent.slice(0, 4), '모터 모델이 맞는지 그룹 99의 모터 정격값을 확인', S.overcurrent[4]], word: '3.05 FW1 bit 1, 4.01', params: ['그룹 99'], page: 245, kw: ['과전류', 'OC'] },
    { name: 'OVERCURRENT', code: '2310', ko: '과전류', cause: '출력 전류가 트립 한계를 넘음.', steps: S.overcurrent, word: '3.05 FW1 bit 1', params: [], page: 245, kw: ['OC', '과부하', '가속'] },
    { name: 'OVERFREQ', code: '7123', ko: '과속도', cause: '모터가 허용 최고 속도보다 빠르게 회전함. 최소·최대 속도 설정 오류, 제동 토크 부족, 토크 지령 운전 중 부하 변동이 원인. 트립 기준은 운전 범위 최대 한계보다 50 Hz 높은 값.', steps: ['최소·최대 속도 설정을 확인', '모터 제동 토크가 충분한지 확인', '토크 제어를 써도 되는 부하인지 확인', '제동 초퍼와 제동 저항이 필요한지 검토'], word: '3.05 FW1 bit 9', params: ['20.01', '20.02', '20.07', '20.08'], page: 245, kw: ['과속', '과주파수', '오버스피드'] },
    { name: 'OVER SWFREQ', code: 'FF55', ko: '스위칭 주파수 과다', cause: '스위칭 주파수가 너무 높음.', steps: ['모터 파라미터(그룹 99) 설정을 확인', '모터 식별 운전(ID Run)이 정상 완료됐는지 확인'], word: '3.06 FW2 bit 9', params: ['그룹 99'], page: 245, kw: ['스위칭', '캐리어'] },
    { name: 'PANEL LOSS', code: '5300', ko: '조작 패널 통신 두절', cause: '제어 위치로 지정된 조작 패널이나 DriveWindow의 통신이 끊김.', steps: ['패널 연결을 확인', '패널 커넥터를 확인', '거치대의 패널을 교체해 봄', '고장 기능 파라미터 30.02를 확인', 'DriveWindow 연결을 확인'], word: '3.06 FW2 bit 13', params: ['30.02'], page: 245, kw: ['패널', '통신', '로더', 'CDP'] },
    { name: 'PARAM CRC', code: '6320', ko: '파라미터 CRC 오류', cause: '순환 중복 검사(CRC)에서 오류가 발생함.', steps: ['제어 보드 전원을 껐다 켬', '제어 보드에 펌웨어를 다시 설치', '제어 보드를 교체'], word: '', params: [], page: 245, kw: ['메모리', '펌웨어', 'RMIO', '보드'] },
    { name: 'POWERFAIL', code: '3381', ko: 'INT 보드 전원 상실 (여러 모듈)', cause: '병렬 인버터 모듈 여러 대에서 INT 보드 전원이 나감.', steps: ['INT 보드 전원 케이블 연결을 확인', 'POW 보드가 정상 동작하는지 확인', 'INT 보드를 교체'], word: '3.17 FW5 bit 9', params: [], page: 245, kw: ['보드 전원', '병렬'] },
    { name: 'POWERF INV xx', code: '3381', ko: 'INT 보드 전원 상실 (한 모듈)', cause: '병렬 인버터 모듈 한 대에서 INT 보드 전원이 나감.', steps: ['INT 보드 전원 케이블 연결을 확인', 'POW 보드가 정상 동작하는지 확인', 'INT 보드를 교체'], word: '3.17 FW5 bit 9, 4.01', params: [], page: 246, kw: ['보드 전원', '병렬'] },
    { name: 'PPCC LINK', code: '5210', ko: 'INT 보드 링크 이상', cause: 'INT 보드로 가는 광 링크에 이상이 있음.', steps: S.ppcc, word: '3.06 FW2 bit 11', params: ['16.09'], page: 246, kw: ['광케이블', '통신', 'RMIO'] },
    { name: 'PPCC LINK xx', code: '5210', ko: '병렬 모듈 INT 보드 링크 이상', cause: '병렬 인버터 모듈 중 하나의 INT 보드 광 연결에 이상이 있음.', steps: S.ppccX, word: '3.06 FW2 bit 11, 4.01', params: [], page: 246, kw: ['광케이블', '통신', 'PBU'] },
    { name: 'PP OVERLOAD', code: '5482', ko: 'IGBT 접합부 과열', cause: 'IGBT 접합부와 케이스 사이 온도 차이가 너무 큼. IGBT를 보호하는 기능이며, 긴 모터 케이블의 출력측 단락으로도 동작함.', steps: ['모터 케이블을 확인'], word: '3.17 FW5 bit 6', params: [], page: 246, kw: ['과부하', '과열', '단락'] },
    { name: 'SC INV xx y', code: '2340', ko: '병렬 모듈 단락', cause: '병렬 인버터 모듈 중 하나에서 단락이 발생함.', steps: ['모터와 모터 케이블을 확인', '해당 모듈의 전력 반도체(IGBT)를 확인'], word: '3.05 FW1 bit 0, 4.01, 4.02', params: [], page: 246, kw: ['쇼트', '단락', 'IGBT', 'SC'] },
    { name: 'SHORT CIRC', code: '2340', ko: '단락', cause: '모터나 모터 케이블이 단락됐거나, 인버터의 출력 브리지가 고장 남.', steps: ['모터와 모터 케이블을 확인', '모터 케이블에 역률 개선 콘덴서나 서지 흡수기가 달려 있지 않은지 확인', '출력 브리지 고장이면 ABB에 문의'], word: '3.05 FW1 bit 0, 4.02', params: [], page: 246, kw: ['쇼트', '합선', 'IGBT', 'SC'] },
    { name: 'SLOT OVERLAP', code: 'FF8A', ko: '옵션 모듈 슬롯 중복', cause: '옵션 모듈 두 개가 같은 연결 위치로 설정됨.', steps: ['파라미터 그룹 98에서 연결 위치 설정을 확인'], word: '', params: ['그룹 98'], page: 246, kw: ['옵션', '슬롯'] },
    { name: 'START INHIBI', code: 'FF7A', ko: '기동 금지 (안전 토크 차단)', cause: '운전 중에 안전 토크 차단(STO)이 동작했거나, 차단된 상태에서 기동 명령을 줌. 옵션 기동 금지 회로가 동작해도 발생.', steps: ['안전 토크 차단 스위치를 닫음', '닫아도 계속되면 ASTO 보드 입력 단자의 전원을 확인', 'ASTO 보드를 교체', '옵션 회로가 있으면 기동 금지 회로(AGPS 보드)를 확인'], word: '3.03 bit 8', params: [], page: 246, kw: ['STO', '안전', '비상정지', 'ASTO', 'START INHIBIT'], note: '안전 회로가 왜 동작했는지 먼저 확인하세요. 사람이 설비 안에 있을 수 있습니다.' },
    { name: 'SUPPLY PHASE', code: '3130', ko: '입력 결상', cause: '중간 회로 직류 전압이 출렁임. 전원 결상, 퓨즈 끊어짐, 정류기 내부 이상이 원인. 전압 맥동이 직류 전압의 13%에 이르면 트립.', steps: ['주전원 퓨즈를 확인', '전원 전압의 불평형을 확인'], word: '3.06 FW2 bit 0', params: [], page: 246, kw: ['결상', '전원 결상', '퓨즈', '불평형'] },
    { name: 'TEMP DIF xx y', code: '4380', ko: '병렬 모듈 온도 차이', cause: TEMP_DIF_CAUSE, steps: S.tempDif, word: '3.17 FW5 bit 8, 4.01', params: [], page: 247, kw: ['온도', '팬', '필터', '병렬'] },
    { name: 'THERMAL MODE', code: 'FF50', ko: '모터 열 보호 모드 부적합', cause: '대용량 모터인데 열 보호 모드가 DTC로 설정됨.', steps: ['파라미터 30.05 설정을 확인'], word: '', params: ['30.05'], page: 247, kw: ['열 보호', '설정'] },
    { name: 'THERMISTOR', code: '4311', ko: '모터 과열 (서미스터)', cause: '모터 온도가 너무 높음. 열 보호를 온도 센서 방식으로 설정한 경우에 해당.', steps: S.thermistor, word: '3.05 FW1 bit 5', params: ['30.04~30.05'], page: 247, kw: ['과열', '온도', 'PTC', 'DI6'] },
    { name: 'UNDERLOAD', code: 'FF6A', ko: '저부하', cause: '모터 부하가 너무 낮음. 구동 설비의 연결이 풀린 경우 등이 원인.', steps: ['구동 설비에 이상이 있는지 확인', '고장 기능 파라미터 30.13~30.15를 확인'], word: '3.05 FW1 bit 8', params: ['30.13~30.15'], page: 247, kw: ['벨트', '커플링', '경부하', '공회전'] },
    { name: 'USER L CURVE', code: '2312', ko: '사용자 부하 곡선 초과', cause: '모터 전류의 누적값이 그룹 72에서 정한 부하 곡선을 넘음.', steps: ['그룹 72 설정을 확인', '72.20에서 정한 냉각 시간이 지난 뒤 리셋'], word: '3.17 FW5 bit 11', params: ['그룹 72', '72.20'], page: 247, kw: ['과부하', '부하 곡선'] },
    { name: 'USER MACRO', code: 'FFA1', ko: '사용자 매크로 없음·손상', cause: '저장된 사용자 매크로가 없거나 파일이 손상됨.', steps: ['사용자 매크로를 새로 만듦'], word: '3.07 SFW bit 1', params: [], page: 247, kw: ['매크로', '설정'] },
  ];

  const warning = [
    { name: 'ACS800 TEMP', code: '4210', ko: '인버터 과열 (IGBT)', cause: 'IGBT 온도가 높음. 100%에 이르면 고장으로 트립.', steps: S.igbtTemp, word: '3.08 AW1 bit 4', params: [], page: 232, kw: ['과열', '온도', '팬', '방열판'] },
    { name: 'AI < MIN FUNC', code: '8110', ko: '아날로그 입력 신호 부족', cause: '아날로그 제어 신호가 최소 허용값보다 낮음. 신호 레벨이 틀렸거나 제어 배선에 이상이 있음.', steps: S.analog, word: '3.09 AW2 bit 10', params: ['30.01'], page: 232, kw: ['4-20mA', '단선', '아날로그', '지령'] },
    { name: 'AD [message]', code: '', ko: '적응 프로그램 메시지', cause: '적응 프로그램(Adaptive Program)의 EVENT 블록이 만든 메시지. 문구는 현장 프로그램마다 다름.', steps: ['적응 프로그램 문서를 보거나 작성자에게 문의'], word: '', params: [], page: 232, kw: ['어댑티브', '사용자 프로그램'] },
    { name: 'BACKUP USED', code: 'FFA3', ko: '파라미터 백업 복원 중', cause: 'PC에 저장한 파라미터 백업을 인버터로 내려받는 중.', steps: ['내려받기가 끝날 때까지 기다림'], word: '', params: [], page: 232, kw: ['복원', '파라미터'], info: true },
    { name: 'BATT FAILURE', code: '5581', ko: 'APBU 백업 배터리 이상', cause: 'APBU 분기 유닛의 메모리 백업 배터리 이상. S3 스위치 설정이 틀렸거나 배터리 전압이 낮음.', steps: ['병렬 인버터면 S3 스위치의 6번을 ON으로 두어 백업 배터리를 사용', '백업 배터리를 교체'], word: '3.18 AW5 bit 15', params: [], page: 232, kw: ['배터리', '건전지', 'APBU'] },
    { name: 'BC OVERHEAT', code: '7114', ko: '제동 초퍼 과부하', cause: '제동 초퍼에 과부하가 걸림.', steps: ['인버터를 정지하고 초퍼를 식힘', ...S.chopperLimits, '공급 교류 전압이 너무 높지 않은지 확인'], word: '3.18 AW5 bit 3', params: ['그룹 27'], page: 232, kw: ['과열', '브레이크', '제동', '회생'] },
    { name: 'BRAKE ACKN', code: 'FF74', ko: '브레이크 확인 신호 이상', cause: '기계 브레이크의 확인 신호가 예상한 상태와 다름.', steps: S.brakeAck, word: '3.16 AW4 bit 3', params: ['그룹 42'], page: 232, kw: ['기계 브레이크', '제동'] },
    { name: 'BR OVERHEAT', code: '7112', ko: '제동 저항 과부하', cause: '제동 저항에 과부하가 걸림.', steps: ['인버터를 정지하고 저항을 식힘', ...S.chopperLimits], word: '3.18 AW5 bit 2', params: ['그룹 27'], page: 232, kw: ['과열', '브레이크', '제동', '회생'] },
    { name: 'CALIBRA DONE', code: 'FF37', ko: '출력 변류기 교정 완료', cause: '출력 전류 변류기 교정이 끝남.', steps: ['그대로 운전을 계속'], word: '', params: [], page: 232, kw: ['교정', 'CT'], info: true },
    { name: 'CALIBRA REQ', code: 'FF36', ko: '출력 변류기 교정 필요', cause: '출력 전류 변류기 교정이 필요함. 스칼라 제어(99.04)에서 스칼라 플라이 스타트(21.08)를 켠 경우 기동할 때 표시됨.', steps: ['교정이 자동으로 시작되므로 잠시 기다림'], word: '', params: ['99.04', '21.08'], page: 232, kw: ['교정', 'CT'], info: true },
    { name: 'COMM MODULE', code: '7510', ko: '필드버스 통신 두절', cause: '인버터와 마스터 사이의 주기 통신이 끊김.', steps: S.comm, word: '3.08 AW1 bit 12', params: ['30.18', '30.19', '그룹 51', '그룹 52'], page: 233, kw: ['통신', 'PLC', 'Profibus', 'Modbus', '통신 이상'] },
    { name: 'DC BUS LIM', code: '3211', ko: '직류 전압에 의한 토크 제한', cause: '중간 회로 직류 전압이 너무 높거나 낮아서 인버터가 토크를 제한 중.', steps: ['알림용 경고임', '고장 기능 파라미터 30.23을 확인'], word: '3.18 AW5 bit 9', params: ['30.23'], page: 233, kw: ['제한', '리미트', 'DC 링크'] },
    { name: 'EARTH FAULT', code: '2330', ko: '지락', cause: '부하 불평형을 감지함. 대개 모터나 모터 케이블의 지락이 원인.', steps: S.earth, word: '3.08 AW1 bit 14', params: ['30.17'], page: 233, kw: ['누전', '접지', '절연', '불평형'], note: INSULATION_NOTE },
    { name: 'ENC CABLE', code: '7310', ko: '엔코더 상 신호 없음', cause: '펄스 엔코더의 상 신호가 들어오지 않음.', steps: S.encCable, word: '3.31 AW6 bit 3', params: ['50.07'], page: 233, kw: ['엔코더', '인코더', 'PG', '단선'] },
    { name: 'ENCODER A<>B', code: '7302', ko: '엔코더 A·B상 바뀜', cause: '펄스 엔코더의 A상과 B상이 서로 바뀌어 연결됨.', steps: ['엔코더 A상과 B상 연결을 서로 바꿈'], word: '3.09 AW2 bit 4', params: [], page: 233, kw: ['엔코더', '인코더', 'PG', '오결선'] },
    { name: 'ENCODER ERR', code: '7301', ko: '엔코더 통신 이상', cause: '엔코더와 인터페이스 모듈 사이, 또는 모듈과 인버터 사이의 통신에 이상이 있음.', steps: S.encErr, word: '3.08 AW1 bit 5', params: ['그룹 50'], page: 233, kw: ['엔코더', '인코더', 'PG'] },
    { name: 'FAN OTEMP', code: 'FF83', ko: '출력 필터 팬 과열', cause: '출력 필터 팬의 온도가 너무 높음. 승압형 드라이브에서만 감시함.', steps: S.choke, word: '3.16 AW4 bit 0', params: [], page: 233, kw: ['과열', '온도', '팬'] },
    { name: 'HW RECONF RQ', code: 'FF38', ko: '인버터 형식 변경됨', cause: '인버터 형식(예: sr0025_3) 설정이 바뀜. 보통 공장이나 시운전 때 바꾸는 값.', steps: ['POWEROFF! 경고가 뜰 때까지 기다린 뒤 제어 보드 전원을 꺼서 변경을 적용'], word: '', params: [], page: 233, kw: ['형식', '하드웨어'] },
    { name: 'ID DONE', code: 'FF32', ko: '모터 식별 여자 완료', cause: '모터 식별 여자가 끝나 운전할 준비가 됨. 정상적인 초기 기동 절차.', steps: ['운전을 계속'], word: '', params: [], page: 234, kw: ['식별', '튜닝'], info: true },
    { name: 'ID MAGN', code: 'FF31', ko: '모터 식별 여자 진행 중', cause: '모터 식별 여자를 하는 중. 정상적인 초기 기동 절차.', steps: ['식별 완료가 표시될 때까지 기다림'], word: '', params: [], page: 234, kw: ['식별', '튜닝'], info: true },
    { name: 'ID MAGN REQ', code: 'FF30', ko: '모터 식별 필요', cause: '모터 식별이 필요함. 여자 방식과 ID Run 중에서 고르기를 기다리는 정상 절차.', steps: ['기동 키를 눌러 식별 여자를 시작하거나, 99.10에서 ID Run을 선택하고 기동'], word: '', params: ['99.10'], page: 234, kw: ['식별', '튜닝'], info: true },
    { name: 'ID N CHANGED', code: 'FF68', ko: '인버터 ID 번호 변경됨', cause: '인버터 ID 번호가 1이 아닌 값으로 바뀜.', steps: ['ID 번호를 1로 되돌림'], word: '', params: [], page: 234, kw: ['국번', '번호', '패널'] },
    { name: 'ID RUN', code: 'FF35', ko: '모터 식별 운전 중', cause: '모터 식별 운전(ID Run)을 하는 중.', steps: ['식별 운전 완료가 표시될 때까지 기다림'], word: '', params: [], page: 234, kw: ['식별', '오토튜닝'], info: true },
    { name: 'ID RUN SEL', code: 'FF33', ko: '모터 식별 운전 대기', cause: 'ID Run이 선택되어 시작할 준비가 됨. 정상 절차.', steps: ['기동 키를 눌러 ID Run을 시작'], word: '', params: [], page: 234, kw: ['식별', '오토튜닝'], info: true },
    { name: 'IN CHOKE TEMP', code: 'FF81', ko: '입력 초크 과열', cause: '입력 초크(리액터) 온도가 너무 높음.', steps: S.choke, word: '3.18 AW5 bit 4', params: [], page: 234, kw: ['과열', '온도', '리액터', '팬'] },
    { name: 'INV CUR LIM', code: '2212', ko: '인버터 전류·출력 제한', cause: '인버터 내부의 전류 또는 출력 한계를 넘음.', steps: ['부하를 줄이거나 가감속 시간을 늘림', '인버터 유효 전력을 제한하거나 전원측 컨버터의 무효 전력 지령(95.06)을 줄임', '고장 기능 파라미터 30.23을 확인'], word: '3.18 AW5 bit 8', params: ['30.23', '95.06'], page: 234, kw: ['제한', '리미트', '과부하'] },
    { name: 'INV DISABLED', code: '3200', ko: 'DC 스위치 열림', cause: '정지 상태에서 옵션 DC 스위치가 열림.', steps: ['DC 스위치를 닫음', 'AFSC-0x 퓨즈 스위치 제어기를 확인'], word: '3.18 AW5 bit 6', params: [], page: 234, kw: ['직류 스위치', 'AFSC'] },
    { name: 'INV OVERTEMP', code: '4290', ko: '컨버터 모듈 과열', cause: '컨버터 모듈 온도가 너무 높음.', steps: S.invTemp, word: '3.31 AW6 bit 0', params: ['95.10'], page: 235, kw: ['과열', '온도', '필터', '팬', '먼지'] },
    { name: 'IO CONFIG', code: 'FF8B', ko: '옵션 I/O 설정 불일치', cause: '프로그램에서 옵션 I/O나 필드버스 모듈의 신호를 쓰도록 했는데, 그 모듈의 통신 설정이 맞지 않음.', steps: ['고장 기능 파라미터 30.22를 확인', '파라미터 그룹 98(옵션 모듈) 설정을 확인'], word: '', params: ['30.22', '그룹 98'], page: 235, kw: ['옵션', 'I/O', '확장 모듈'] },
    { name: 'MACRO CHANGE', code: 'FF69', ko: '매크로 복원·저장 중', cause: '매크로를 복원하거나 사용자 매크로를 저장하는 중.', steps: ['작업이 끝날 때까지 기다림'], word: '', params: [], page: 235, kw: ['매크로'], info: true },
    { name: 'MOD BOARD T', code: 'FF88', ko: '모듈 AINT 보드 과열', cause: '인버터 모듈의 AINT 보드 온도가 너무 높음.', steps: S.modBoard, word: '9.11 AW3 bit 14', params: [], page: 235, kw: ['과열', '온도', 'AINT', '팬'] },
    { name: 'MOD CHOKE T', code: 'FF89', ko: '수냉 모듈 초크 과열', cause: '수냉식 R8i 인버터 모듈의 초크 온도가 너무 높음.', steps: S.modChoke, word: '9.11 AW3 bit 13', params: [], page: 235, kw: ['과열', '온도', '수냉', 'R8i'] },
    { name: 'MOT CUR LIM', code: '2300', ko: '모터 전류 제한', cause: '최대 전류(20.03) 설정에 따라 인버터가 모터 전류를 제한 중.', steps: ['부하를 줄이거나 가감속 시간을 늘림', '최대 전류(20.03) 값을 올림', '고장 기능 파라미터 30.23을 확인'], word: '3.18 AW5 bit 10', params: ['20.03', '30.23'], page: 235, kw: ['제한', '리미트', '과부하'], note: '20.03을 올리기 전에 모터와 인버터의 정격 전류를 넘지 않는지 확인하세요.' },
    { name: 'MOTOR STALL', code: '7121', ko: '모터 스톨 (구속)', cause: '모터가 스톨 영역에서 운전 중임. 과부하나 모터 출력 부족 등이 원인.', steps: ['모터 부하와 인버터 정격을 확인', '고장 기능 파라미터 30.10을 확인'], word: '3.09 AW2 bit 9', params: ['30.10'], page: 235, kw: ['구속', '과부하', '걸림'] },
    { name: 'MOTOR STARTS', code: 'FF34', ko: '모터 식별 운전 시작', cause: '모터 식별 운전(ID Run)이 시작됨. 정상 절차.', steps: ['식별 완료가 표시될 때까지 기다림'], word: '', params: [], page: 235, kw: ['식별', '오토튜닝'], info: true },
    { name: 'MOTOR TEMP', code: '4310', ko: '모터 과열 (추정)', cause: '모터 온도가 높거나 높은 것으로 계산됨. 과부하, 모터 출력 부족, 냉각 불량, 잘못된 초기 설정값이 원인.', steps: ['모터 정격, 부하, 냉각 상태를 확인', ...S.motorTemp.slice(1)], word: '3.08 AW1 bit 3', params: ['30.04~30.09'], page: 236, kw: ['과열', '온도', '과부하', 'OL'] },
    { name: 'MOTOR 1 TEMP', code: '4312', ko: '모터 1 측정 온도 초과', cause: '측정한 모터 1 온도가 경고 한계(35.02)를 넘음.', steps: ['경고 한계값을 확인', '실제 센서 수가 파라미터 설정과 같은지 확인', '모터를 식히고 냉각 팬과 냉각 표면을 점검·청소'], word: '3.16 AW4 bit 1', params: ['35.02'], page: 236, kw: ['과열', 'PT100', 'PTC'] },
    { name: 'MOTOR 2 TEMP', code: '4313', ko: '모터 2 측정 온도 초과', cause: '측정한 모터 2 온도가 경고 한계(35.05)를 넘음.', steps: ['경고 한계값을 확인', '실제 센서 수가 파라미터 설정과 같은지 확인', '모터를 식히고 냉각 팬과 냉각 표면을 점검·청소'], word: '3.16 AW4 bit 2', params: ['35.05'], page: 236, kw: ['과열', 'PT100', 'PTC'] },
    { name: 'MOT POW LIM', code: 'FF86', ko: '모터 출력 제한', cause: '출력 한계(20.11, 20.12) 설정에 따라 인버터가 모터 출력을 제한 중.', steps: ['알림용 경고임', '구동 출력 한계(20.11)와 회생 출력 한계(20.12)를 확인', '고장 기능 파라미터 30.23을 확인'], word: '3.18 AW5 bit 12', params: ['20.11', '20.12', '30.23'], page: 236, kw: ['제한', '리미트', '파워'] },
    { name: 'MOT TORQ LIM', code: 'FF85', ko: '모터 토크 제한', cause: '계산한 최대 토크 한계나 토크 한계 설정(20.13, 20.14)에 따라 인버터가 토크를 제한 중.', steps: ['알림용 경고임', '토크 한계 설정(20.13, 20.14)을 확인', '고장 기능 파라미터 30.23을 확인', '리미트 워드 1의 비트 0이 1이면 모터 파라미터(그룹 99)와 ID Run 완료 여부를 확인'], word: '3.18 AW5 bit 11', params: ['20.13', '20.14', '30.23', '그룹 99'], page: 236, kw: ['제한', '리미트', '토크'] },
    { name: 'PANEL LOSS', code: '5300', ko: '조작 패널 통신 두절', cause: '제어 위치로 지정된 조작 패널의 통신이 끊김.', steps: ['패널 연결을 확인', '패널 커넥터를 확인', '거치대의 패널을 교체해 봄', '고장 기능 파라미터 30.02를 확인'], word: '3.09 AW2 bit 13', params: ['30.02'], page: 236, kw: ['패널', '통신', '로더', 'CDP'] },
    { name: 'POINTER ERROR', code: 'FFD0', ko: '신호원 지정 오류', cause: '신호원을 고르는 포인터 파라미터가 없는 파라미터를 가리킴.', steps: ['신호원 선택(포인터) 파라미터 설정을 확인'], word: '', params: [], page: 236, kw: ['포인터', '설정'] },
    { name: '->POWEROFF!', code: 'FF39', ko: '제어 보드 전원 끄기 요청', cause: '인버터 형식(예: sr0025_3) 설정이 바뀌어 적용을 기다리는 중.', steps: ['제어 보드 전원을 꺼서 형식 변경을 적용'], word: '', params: [], page: 236, kw: ['전원', '형식', '하드웨어'] },
    { name: 'PPCC LINK', code: '5210', ko: 'INT 보드 링크 이상', cause: 'INT 보드로 가는 광 링크에 이상이 있음.', steps: S.ppcc, word: '3.06 FW2 bit 11', params: ['16.09'], page: 237, kw: ['광케이블', '통신', 'RMIO'] },
    { name: 'PPCC LINK xx', code: '5210', ko: '병렬 모듈 INT 보드 링크 이상', cause: '병렬 인버터 모듈 중 하나의 INT 보드 광 연결에 이상이 있음.', steps: S.ppccX, word: '3.06 FW2 bit 11, 4.01', params: [], page: 237, kw: ['광케이블', '통신', 'PBU'] },
    { name: 'PP OVERLOAD', code: '5482', ko: 'IGBT 접합부 과열', cause: 'IGBT 접합부와 케이스 사이 온도 차이가 너무 큼. 낮은 주파수에서 과부하가 걸리거나, 부하와 관성이 큰 상태에서 방향을 급히 바꿀 때 생길 수 있음.', steps: ['가감속 시간을 늘림', '부하를 줄임'], word: '3.18 AW5 bit 5', params: [], page: 237, kw: ['과부하', '과열', '저속'] },
    { name: 'REPLACE FAN', code: '4280', ko: '냉각 팬 교체 시기', cause: '인버터 냉각 팬의 운전 시간이 예상 수명을 넘음.', steps: ['팬을 교체', '팬 운전 시간 카운터(01.44)를 리셋'], word: '3.18 AW5 bit 0', params: ['01.44'], page: 237, kw: ['팬', '수명', '교체'] },
    { name: 'RUN ENABLE', code: 'FF8E', ko: '운전 허가 신호 없음', cause: '운전 허가(Run Enable) 신호가 들어오지 않음.', steps: ['파라미터 16.01 설정을 확인', '신호를 켜거나 신호원의 배선을 확인'], word: '3.06 FW2 bit 4', params: ['16.01'], page: 237, kw: ['인터록', '기동 안됨', '운전 허가'] },
    { name: 'SLEEP MODE', code: 'FF8C', ko: '슬립 모드', cause: '슬립 기능이 동작해 대기 상태로 들어감.', steps: ['파라미터 그룹 40(PID 제어)을 참고'], word: '3.16 AW4 bit 4', params: ['그룹 40'], page: 237, kw: ['절전', 'PID', '대기'], info: true },
    { name: 'START INHIBI', code: 'FF7A', ko: '기동 금지 (안전 토크 차단)', cause: '정지 상태에서 안전 토크 차단(STO)이 동작함. 옵션 기동 금지 회로가 동작해도 발생.', steps: ['안전 토크 차단 스위치를 닫음', '닫아도 계속되면 ASTO 보드 입력 단자의 전원을 확인', 'ASTO 보드를 교체', '옵션 회로가 있으면 기동 금지 회로(AGPS 보드)를 확인'], word: 'AW1 bit 0', params: [], page: 237, kw: ['STO', '안전', '비상정지', 'ASTO', 'START INHIBIT'], note: '안전 회로가 왜 동작했는지 먼저 확인하세요. 사람이 설비 안에 있을 수 있습니다.' },
    { name: 'START INTERL', code: 'FF8D', ko: '기동 인터록 신호 없음', cause: '기동 인터록(Start Interlock) 신호가 들어오지 않음.', steps: ['RMIO 보드의 기동 인터록 입력에 연결된 회로를 확인'], word: '', params: [], page: 237, kw: ['인터록', '기동 안됨', 'START INTERLOCK', 'RMIO'] },
    { name: 'SYNCRO SPEED', code: 'FF87', ko: '모터 정격 속도 설정 오류', cause: '정격 속도(99.08)가 동기 속도에 너무 가까움. 허용 차이는 0.1%이며 DTC 모드에서만 표시됨.', steps: ['모터 명판의 정격 속도를 확인하고 99.08에 정확히 입력'], word: '3.18 AW5 bit 1', params: ['99.08'], page: 237, kw: ['동기 속도', '명판', 'SYNCHRO'] },
    { name: 'TEMP DIF xx y', code: '4380', ko: '병렬 모듈 온도 차이', cause: TEMP_DIF_CAUSE, steps: S.tempDif, word: '4.01', params: [], page: 238, kw: ['온도', '팬', '필터', '병렬'] },
    { name: 'THERMISTOR', code: '4311', ko: '모터 과열 (서미스터)', cause: '모터 온도가 너무 높음. 열 보호를 온도 센서 방식으로 설정한 경우에 해당.', steps: S.thermistor, word: '3.08 AW1 bit 2', params: ['30.04~30.05'], page: 238, kw: ['과열', '온도', 'PTC', 'DI6'] },
    { name: 'T MEAS ALM', code: 'FF91', ko: '모터 온도 측정 범위 이탈', cause: '모터 온도 측정값이 허용 범위를 벗어남.', steps: ['모터 온도 측정 회로의 연결을 확인'], word: '3.08 AW1 bit 6', params: [], page: 238, kw: ['온도', '센서', 'PT100', '단선'] },
    { name: 'UNDERLOAD', code: 'FF6A', ko: '저부하', cause: '모터 부하가 너무 낮음. 구동 설비의 연결이 풀린 경우 등이 원인.', steps: ['구동 설비에 이상이 있는지 확인', '고장 기능 파라미터 30.13을 확인'], word: '3.09 AW2 bit 1', params: ['30.13'], page: 238, kw: ['벨트', '커플링', '경부하', '공회전'] },
    { name: 'USER L CURVE', code: '2312', ko: '사용자 부하 곡선 초과', cause: '모터 전류의 누적값이 그룹 72에서 정한 부하 곡선을 넘음.', steps: ['그룹 72 설정을 확인', '부하를 줄임'], word: '3.18 AW5 bit 13', params: ['그룹 72'], page: 238, kw: ['과부하', '부하 곡선'] },
  ];

  const panel = [
    { name: 'DOWNLOADING FAILED', ko: '패널 내려받기 실패', cause: '패널에서 인버터로 데이터를 복사하지 못함.', steps: ['패널이 로컬 모드인지 확인', '다시 시도 (링크에 간섭이 있었을 수 있음)', '계속되면 ABB에 문의'], params: [], kw: ['다운로드', '복사', '파라미터'] },
    { name: 'DRIVE IS RUNNING DOWNLOADING NOT POSSIBLE', ko: '운전 중이라 내려받기 불가', cause: '모터가 도는 동안에는 내려받을 수 없음.', steps: ['모터를 정지한 뒤 내려받기'], params: [], kw: ['다운로드', '복사'] },
    { name: 'NO COMMUNICATION (X)', ko: '패널 통신 안 됨', cause: '패널 링크의 배선 문제나 하드웨어 고장. (4)가 표시되면 패널 종류가 인버터 프로그램 버전과 맞지 않음.', steps: ['패널 링크 연결을 확인', 'RESET 키를 누르고 최대 30초 기다림', '패널 종류(패널 덮개에 표시)와 프로그램 버전(33.02)을 확인'], params: ['33.02'], kw: ['통신', '패널', '배선'] },
    { name: 'NO FREE ID NUMBERS ID NUMBER SETTING NOT POSSIBLE', ko: '빈 ID 번호 없음', cause: '패널 링크에 이미 31대가 연결됨.', steps: ['다른 기기 한 대를 링크에서 분리해 번호를 비움'], params: [], kw: ['국번', '번호'] },
    { name: 'NOT UPLOADED DOWNLOADING NOT POSSIBLE', ko: '올려받은 데이터 없음', cause: '인버터에서 패널로 올려받기를 한 적이 없음.', steps: ['올려받기(업로드)를 먼저 한 뒤 내려받기'], params: [], kw: ['업로드', '다운로드', '복사'] },
    { name: 'UPLOADING FAILED', ko: '패널 올려받기 실패', cause: '인버터에서 패널로 데이터를 복사하지 못함.', steps: ['다시 시도 (링크에 간섭이 있었을 수 있음)', '계속되면 ABB에 문의'], params: [], kw: ['업로드', '복사', '파라미터'] },
    { name: 'WRITE ACCESS DENIED PARAMETER SETTING NOT POSSIBLE', ko: '파라미터 변경 불가', cause: '운전 중에는 바꿀 수 없는 파라미터이거나, 파라미터 잠금이 걸려 있음.', steps: ['모터를 정지한 뒤 값을 변경', '파라미터 잠금(16.02)을 해제'], params: ['16.02'], kw: ['잠금', '설정', '락'] },
  ].map((e) => ({ code: '', word: '', page: 239, info: true, ...e }));

  const slug = (s) => s.replace(/<>/g, ' ').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
  const tag = (type, list) => list.map((e) => ({ id: `${type}-${slug(e.name)}`, type, ...e }));

  root.ACS800_DATA = {
    source: 'ABB ACS800 Standard Control Program 7.x Firmware Manual, 3AFE64527592 REV L (2011-08-25)',
    sourceUrl: 'https://library.e.abb.com/public/6f96ed70e1b467a9c12578f80034ed25/EN_ACS800_Standard_FW_L.pdf',
    entries: [...tag('fault', fault), ...tag('warning', warning), ...tag('panel', panel)],
  };
})(globalThis);
