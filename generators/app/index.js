
const Generator = require('yeoman-generator');
const path = require('path');
const fs = require('fs');
const ibmdb = require('ibm_db');

// ---- Fixed DB connection info (modify as needed) ----
const JDBC_URL = 'jdbc:log4jdbc:db2://127.0.0.1:55000/riadb:currentSchema=GRS_BPA;';
const USER = 'root';
const PASS = 'root';

function parseLog4JdbcDb2Url(jdbcUrl) {
  const m = jdbcUrl.match(/^jdbc:(?:log4jdbc:)?db2:\/\/([^:\/]+):(\d+)\/([^:;]+)(?::([^;]*))?;?$/i);
  if (!m) throw new Error('지원하지 않는 JDBC URL 형식입니다: ' + jdbcUrl);
  const host = m[1], port = parseInt(m[2], 10), db = m[3];
  const paramsStr = m[4] || '';
  const params = {};
  paramsStr.split(';').filter(Boolean).forEach(kv => {
    const [k, v] = kv.split('=');
    if (k) params[k.trim()] = (v || '').trim();
  });
  return { host, port, db, params };
}

function buildConnStr({ host, port, db, user, password, schema }) {
  let conn = `DATABASE=${db};HOSTNAME=${host};PORT=${port};PROTOCOL=TCPIP;UID=${user};PWD=${password};`;
  if (schema) conn += `CurrentSchema=${schema};`;
  return conn;
}

function toCamel(name) {
  return name.toLowerCase().split('_').map((s, i) => i === 0 ? s : (s.charAt(0).toUpperCase() + s.slice(1))).join('');
}
function mapDb2ToJava(typ) {
  const t = String(typ || '').toUpperCase();
  if (t === 'SMALLINT') return { type: 'Integer' };
  if (t === 'INTEGER' || t === 'INT') return { type: 'Integer' };
  if (t === 'BIGINT') return { type: 'Long' };
  if (t === 'DECIMAL' || t === 'NUMERIC' || t === 'DECFLOAT') return { type: 'java.math.BigDecimal', import: 'java.math.BigDecimal' };
  if (t === 'REAL') return { type: 'Float' };
  if (t === 'DOUBLE' || t === 'FLOAT') return { type: 'Double' };
  if ([ 'CHAR','VARCHAR','CLOB','GRAPHIC','VARGRAPHIC','DBCLOB' ].includes(t)) return { type: 'String' };
  if (t === 'BLOB') return { type: 'byte[]' };
  if (t === 'DATE') return { type: 'java.time.LocalDate', import: 'java.time.LocalDate' };
  if (t === 'TIME') return { type: 'java.time.LocalTime', import: 'java.time.LocalTime' };
  if (t === 'TIMESTAMP') return { type: 'java.time.LocalDateTime', import: 'java.time.LocalDateTime' };
  return { type: 'String' };
}

async function withConnection(connStr, fn) {
  const conn = await ibmdb.open(connStr);
  try { return await fn(conn); } finally { await conn.close(); }
}

module.exports = class extends Generator {
  async prompting() {
    // 0) 로고 출력
    try {
      const logoPath = path.resolve(__dirname, '../../logo.txt');
      const logo = fs.readFileSync(logoPath, 'utf-8');
      this.log('\n' + logo + '\n');
    } catch (e) {
      this.log('chmm code generator');
    }

    this.answers = await this.prompt([
      { type: 'input', name: 'jdbcUrl', message: 'Db2 JDBC URL', default: JDBC_URL, validate: v => !!v || 'JDBC URL을 입력하세요' },
      { type: 'input', name: 'dbUser', message: 'Db2 User ID', default: USER, validate: v => !!v || '아이디를 입력하세요' },
      { type: 'password', name: 'dbPass', message: 'Db2 Password', default: PASS, mask: '*', validate: v => !!v || '비밀번호를 입력하세요' },
      { type: 'list', name: 'mode', message: '생성 모드 선택', choices: [
        { name: 'DB Only (domain + mapper + xml)', value: 'db' },
        { name: 'Full API (Controller/Service/DTO 포함)', value: 'api' }
      ], default: 'api' },
      { type: 'input', name: 'domainName', message: '생성할 도메인명 (클래스명, PascalCase. 예: AuthGroup)', filter:v=> (v||'').trim(), validate:v=> /^[A-Z][A-Za-z0-9_]*$/.test(v)||'대문자로 시작하는 영문/숫자/밑줄' },
      { type: 'input', name: 'tableName', message: '선택할 DB 테이블명 (예: db_test)', filter:v=> (v||'').trim(), validate:v=> !!v || '테이블명을 입력하세요' },
      { type: 'input', name: 'packageName', message: '패키지 이름 (예: net.lotte.admin.test)', validate: v=> /^[a-zA-Z_][\w.]+$/.test(v)||'유효한 Java 패키지명' }
    ]);

    const urlInfo = parseLog4JdbcDb2Url(this.answers.jdbcUrl);
    const schema = (urlInfo.params.currentSchema || urlInfo.params.currentschema || this.answers.dbUser).toUpperCase();
    this.dbContext = { host: urlInfo.host, port: urlInfo.port, db: urlInfo.db, schema, user: this.answers.dbUser, password: this.answers.dbPass };

    // table exists?
    const connStr = buildConnStr({ ...this.dbContext });
    const TAB = this.answers.tableName.toUpperCase();
    const exists = await withConnection(connStr, async (conn) => {
      const rows = await conn.query("SELECT 1 FROM SYSCAT.TABLES WHERE TABSCHEMA=? AND TABNAME=? FETCH FIRST 1 ROWS ONLY", [this.dbContext.schema, TAB]);
      return rows && rows.length > 0;
    });
    if (!exists) throw new Error(`테이블이 존재하지 않습니다: ${this.dbContext.schema}.${TAB}`);

    this.meta = { TAB };
  }

  async writing() {
    const { mode, domainName, packageName } = this.answers;
    const TAB = this.meta.TAB;
    const pkg = packageName;
    const baseJavaDir = path.join('src/main/java', pkg.replace(/\./g, '/'));

    const connStr = buildConnStr({ ...this.dbContext });
    const { cols, pkRows } = await withConnection(connStr, async (conn) => {
      const cols = await conn.query(
        `SELECT COLNO, COLNAME, TYPENAME, LENGTH, SCALE, NULLS
           FROM SYSCAT.COLUMNS
          WHERE TABSCHEMA=? AND TABNAME=?
          ORDER BY COLNO`,
        [this.dbContext.schema, TAB]
      );
      const pkRows = await conn.query(
        `SELECT k.COLNAME
           FROM SYSCAT.KEYCOLUSE k
           JOIN SYSCAT.TABCONST c ON k.CONSTNAME=c.CONSTNAME AND k.TABSCHEMA=c.TABSCHEMA AND k.TABNAME=c.TABNAME
          WHERE c.TYPE='P' AND k.TABSCHEMA=? AND k.TABNAME=?
          ORDER BY k.COLSEQ`,
        [this.dbContext.schema, TAB]
      );
      return { cols, pkRows };
    });

    const pkSet = new Set(pkRows.map(r => String(r.COLNAME).toUpperCase()));
    const fields = cols.map(r => {
      const java = mapDb2ToJava(r.TYPENAME);
      const prop = toCamel(r.COLNAME);
      return { colname: r.COLNAME, prop, jdbcType: String(r.TYPENAME).toUpperCase(), javaType: java.type, importType: java.import, nullable: String(r.NULLS||'').toUpperCase()==='Y', isPk: pkSet.has(String(r.COLNAME).toUpperCase()) };
    });

    const imports = Array.from(new Set(fields.map(f=>f.importType).filter(Boolean))).sort();
    const pkFields = fields.filter(f=>f.isPk);
    const hasSinglePk = pkFields.length === 1;
    const singlePk = hasSinglePk ? pkFields[0] : null;

    // VO + Mapper Interface + XML
    this.fs.copyTpl(this.templatePath('VO.java.ejs'), this.destinationPath(`${baseJavaDir}/domain/${domainName}VO.java`), { packageName: pkg, domainName, fields, imports });
    this.fs.copyTpl(this.templatePath('Mapper.java.ejs'), this.destinationPath(`${baseJavaDir}/domain/${domainName}Mapper.java`), { packageName: pkg, domainName });

    const xmlPath = path.join('src','main','resources','sql','service', domainName, `${domainName}.xml`);
    this.fs.copyTpl(this.templatePath('Mapper.xml.ejs'), this.destinationPath(xmlPath), { packageName: pkg, domainName, schema: this.dbContext.schema, table: TAB, fields, pkFields });

    if (mode === 'api') {
      const apiBase = `/api/${domainName}`;
      this.fs.copyTpl(this.templatePath('DTO.java.ejs'), this.destinationPath(`${baseJavaDir}/api/dto/${domainName}DTO.java`), { packageName: pkg, domainName, fields, imports });
      this.fs.copyTpl(this.templatePath('Query.java.ejs'), this.destinationPath(`${baseJavaDir}/api/dto/${domainName}Query.java`), { packageName: pkg, domainName, fields });
      this.fs.copyTpl(this.templatePath('Service.java.ejs'), this.destinationPath(`${baseJavaDir}/service/${domainName}Service.java`), { packageName: pkg, domainName, hasSinglePk, singlePk });
      this.fs.copyTpl(this.templatePath('ServiceImpl.java.ejs'), this.destinationPath(`${baseJavaDir}/service/${domainName}ServiceImpl.java`), { packageName: pkg, domainName, hasSinglePk, singlePk });
      this.fs.copyTpl(this.templatePath('Controller.java.ejs'), this.destinationPath(`${baseJavaDir}/api/${domainName}Controller.java`), { packageName: pkg, domainName, apiBase, hasSinglePk, singlePk });
    }
  }

  end() {
    this.log();
    this.log('✔ chmm 코드 생성 완료');
    this.log('※ mybatis-spring-boot-starter, Lombok(선택) 의존성을 pom.xml에 추가하세요.');
    this.log('※ Mapper XML 로딩: mybatis.mapper-locations=classpath:sql/service/**/*xml');
  }
};
