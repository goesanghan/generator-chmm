# generator-chmm

`generator-chmm`은 Db2 데이터베이스의 테이블 스키마를 자동으로 분석하여 Spring Boot + MyBatis 환경에서 사용할 수 있는 도메인 객체 및 API 코드를 생성해 주는 **Yeoman Generator**입니다.

---

## 1. Yeoman이란 무엇인가요?

**Yeoman**은 현대적인 웹 및 백엔드 애플리케이션의 개발 생산성을 극대화하기 위한 스캐폴딩(Scaffolding) 도구 모음입니다. 

*   **스캐폴딩(Scaffolding)**: 새로운 프로젝트나 특정 기능 모듈을 시작할 때 필요한 디렉토리 구조, 기본 설정 파일, 보일러플레이트 코드를 자동으로 생성해 주는 과정을 의미합니다.
*   **Generator**: Yeoman 에코시스템 내에서 플러그인처럼 동작하는 소스코드 생성기입니다. `generator-chmm`과 같은 사용자 정의 Generator를 실행하면, 대화형 프롬프트를 통해 사용자 입력을 받고 그에 맞춘 최적의 코드를 자동으로 빌드해 줍니다.

---

## 2. 주요 기능

*   **Db2 스키마 자동 인트로스펙션(Introspection)**: 데이터베이스 카탈로그(`SYSCAT.TABLES`, `SYSCAT.COLUMNS`, `SYSCAT.KEYCOLUSE`)를 실시간으로 조회하여 컬럼명, 데이터 타입, Null 여부, PK 정보를 자동으로 추출합니다.
*   **Java 타입 자동 매핑**: Db2의 데이터 타입(e.g., `VARCHAR`, `DECIMAL`, `TIMESTAMP` 등)을 적절한 Java 타입(e.g., `String`, `BigDecimal`, `LocalDateTime` 등)으로 변환해 줍니다.
*   **두 가지 코드 생성 모드 지원**:
    1.  **DB Only (domain + mapper + xml)**: 데이터베이스 처리를 위한 최소 구성 요소인 VO, Mapper interface, MyBatis XML 파일만 생성합니다.
    2.  **Full API**: DB Only 요소 외에 웹 계층 컨트롤러, 비즈니스 서비스 레이어 및 DTO, Query 객체까지 종합 세트로 생성합니다.

---

## 3. 설치 방법 (Installation)

`generator-chmm`을 사용하려면 먼저 Node.js(16버전 이상 권장) 환경과 Yeoman이 시스템에 전역 설치되어 있어야 합니다.

### 1) Yeoman 전역 설치
터미널 혹은 명령 프롬프트(CMD)를 열고 다음 명령어를 실행하여 Yeoman을 전역 설치합니다.
```bash
npm install -g yo
```

### 2) generator-chmm 설치 및 링크
현재 `generator-chmm` 프로젝트의 루트 디렉토리로 이동한 뒤, 로컬 링크를 생성하여 Yeoman이 이 Generator를 인식할 수 있도록 합니다.

```bash
# 프로젝트 디렉토리로 이동
cd /path/to/generator-chmm

# 로컬 패키지를 글로벌에 링크
npm link
```
*또는 `npm install -g .` 명령어로 로컬 디렉토리에서 전역 패키지로 직접 설치할 수도 있습니다.*

---

## 4. 기본 설정 (Configuration)

이 생성기는 실행 시 프롬프트에서 DB 연결 정보를 직접 입력받습니다. 매번 입력하는 번거로움을 줄이기 위해, 자주 사용하는 DB 연결 기본값(Default)을 설정할 수 있습니다.

[generators/app/index.js](file:///C:/Users/LOTTE/Downloads/generator-chmm/generators/app/index.js) 파일의 상단에 정의된 기본값을 현재 개발 환경에 맞춰 수정해 두면 프롬프트 입력 시 편리하게 사용할 수 있습니다.

```javascript
// ---- Fixed DB connection info (modify as needed) ----
const JDBC_URL = 'jdbc:log4jdbc:db2://127.0.0.1:55000/riadb:currentSchema=GRS_BPA;';
const USER = 'root';
const PASS = 'root';
```

---

## 5. 사용법 (Usage)

설치 및 설정이 완료되었다면 Spring Boot 프로젝트의 **루트 디렉토리**로 이동한 뒤 다음 명령어를 실행합니다.

```bash
yo chmm
```

실행 후 생성기의 로고가 표시되며, 다음과 같은 대화형 질문을 통해 코드 작성을 진행합니다.

1.  **Db2 JDBC URL**: 접속할 Db2의 JDBC URL 주소를 입력합니다.
2.  **Db2 User ID**: Db2 접속 사용자명을 입력합니다.
3.  **Db2 Password**: Db2 접속 비밀번호를 입력합니다. (입력 시 마스킹 처리됨)
4.  **생성 모드 선택**:
    *   `DB Only (domain + mapper + xml)`: DB 연동 기본 코드만 생성
    *   `Full API (Controller/Service/DTO 포함)`: Controller 및 Service를 포함한 전체 API 코드 생성
5.  **도메인명 입력 (생성할 도메인명)**: 생성할 클래스의 기준이 될 도메인 이름 (PascalCase, 예: `AuthGroup`)
6.  **테이블명 입력 (선택할 DB 테이블명)**: Db2 데이터베이스에 존재하는 테이블 이름 (예: `TB_AUTH_GROUP`)
7.  **패키지 이름 입력 (패키지 이름)**: Java 패키지 경로 (예: `net.lotte.admin.test`)

---

## 6. 생성되는 파일 구조

질문 프로세스가 끝나면 지정한 패키지 경로에 맞게 다음과 같이 파일들이 생성됩니다. (`Full API` 모드 기준)

```text
src/main/
├── java/
│   └── [package-path]/
│       ├── api/
│       │   ├── [DomainName]Controller.java      # 웹 컨트롤러
│       │   └── dto/
│       │       ├── [DomainName]DTO.java         # 데이터 전송 객체
│       │       └── [DomainName]Query.java       # 조회 조건 쿼리 객체
│       ├── domain/
│       │   ├── [DomainName]VO.java              # DB 매핑 VO Entity
│       │   └── [DomainName]Mapper.java          # MyBatis Mapper 인터페이스
│       └── service/
│           ├── [DomainName]Service.java         # 서비스 인터페이스
│           └── [DomainName]ServiceImpl.java     # 서비스 구현체
└── resources/
    └── sql/
        └── service/
            └── [DomainName]/
                └── [DomainName].xml             # MyBatis Mapper XML (CRUD 쿼리)
```

---

## 7. 생성 후 추가 작업

코드 생성이 완료된 후 스프링 부트 프로젝트가 정상 작동하려면 다음 의존성과 설정이 빌드 파일(`pom.xml`) 및 설정 파일(`application.yml`)에 포함되어 있어야 합니다.

### 1) pom.xml 의존성 추가
MyBatis 연동 모듈 및 DTO/VO 개발 편의성을 위한 Lombok 라이브러리(선택)를 추가합니다.

```xml
<!-- MyBatis Spring Boot Starter -->
<dependency>
    <groupId>org.mybatis.spring.boot</groupId>
    <artifactId>mybatis-spring-boot-starter</artifactId>
    <version>3.0.3</version> <!-- 스프링 부트 버전에 맞게 수정 -->
</dependency>

<!-- Lombok -->
<dependency>
    <groupId>org.projectlombok</groupId>
    <artifactId>lombok</artifactId>
    <optional>true</optional>
</dependency>
```

### 2) application.yml 설정 추가
생성된 XML 파일들이 MyBatis 에 의해 올바르게 로딩될 수 있도록 스캔 경로 지정을 수행합니다.

```yaml
mybatis:
  mapper-locations: classpath:sql/service/**/*.xml
  type-aliases-package: [지정한_패키지_경로].domain
```
