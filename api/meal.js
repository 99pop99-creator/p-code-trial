/**
 * Vercel Serverless Function: /api/meal
 * 브라우저에 나이스(NEIS) API 키를 노출하지 않고 서버에서 안전하게 급식 데이터를 조회합니다.
 *
 * Vercel 프로젝트 설정 > Environment Variables에 아래 환경변수를 등록하세요:
 *   - NEIS_API_KEY: 나이스 교육정보 개방 포털 API 인증키 (필수)
 */

const NEIS_API_URL = 'https://open.neis.go.kr/hub/mealServiceDietInfo';
const ATPT_OFCDC_SC_CODE = process.env.NEIS_OFFICE_CODE || 'J10'; // 경기도교육청
const SD_SCHUL_CODE = process.env.NEIS_SCHOOL_CODE || '7751025';  // 문정중학교

module.exports = async function handler(req, res) {
    // GET 요청만 허용
    if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return res.status(405).json({ error: '허용되지 않은 요청 방식입니다.' });
    }

    // 환경변수에서 API 키 로드
    const apiKey = process.env.NEIS_API_KEY;
    if (!apiKey) {
        console.error('[api/meal] NEIS_API_KEY 환경변수가 설정되지 않았습니다.');
        return res.status(500).json({
            error: '서버에 NEIS_API_KEY 환경변수가 설정되지 않았습니다. Vercel 설정에서 환경변수를 추가해 주세요.'
        });
    }

    // 날짜 파라미터 검증 (YYYYMMDD 형식 8자리 숫자)
    const rawYmd = req.query && req.query.ymd;
    const ymd = Array.isArray(rawYmd) ? rawYmd[0] : rawYmd;
    if (typeof ymd !== 'string' || !/^\d{8}$/.test(ymd)) {
        return res.status(400).json({
            error: '올바른 날짜 형식(YYYYMMDD)을 전달해 주세요.'
        });
    }

    // 나이스 API 요청 URL 구성 (서버 내부에서만 KEY 사용)
    const params = new URLSearchParams({
        KEY: apiKey,
        Type: 'json',
        pIndex: '1',
        pSize: '10',
        ATPT_OFCDC_SC_CODE,
        SD_SCHUL_CODE,
        MLSV_YMD: String(ymd)
    });

    try {
        const neisResponse = await fetch(`${NEIS_API_URL}?${params.toString()}`);

        if (!neisResponse.ok) {
            return res.status(neisResponse.status).json({
                error: `나이스 API 응답 오류 (HTTP ${neisResponse.status})`
            });
        }

        const data = await neisResponse.json();

        // 급식 데이터는 자주 바뀌지 않으므로 Vercel 엣지 캐시(30분) 적용
        res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');
        return res.status(200).json(data);
    } catch (error) {
        console.error('[api/meal] 나이스 API 호출 실패:', error);
        return res.status(502).json({
            error: '나이스 급식 서버와 통신하는 중 오류가 발생했습니다.'
        });
    }
};
