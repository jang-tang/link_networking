// 1:1 대화카드 질문. id는 대화 기록(talk_note.qid)에 저장되므로 한번 정하면 바꾸지 않는다.
// 선정 근거와 사용자 피드백 반영 내역은 docs/대화질문-리서치.md 참고
export const CATEGORY = { balance: '창업 밸런스 게임', tool: '툴 · 인사이트', project: '프로젝트', interest: '관심사', today: '오늘 행사', path: '창업 성향 · 진로' };

export const QUESTIONS = [
  { id: 'ai-tool', cat: 'tool', q: '요즘 제일 잘 쓰는 AI 툴이 뭐예요?', follow: '프로젝트에선 어떻게 쓰고 있어요?' },
  { id: 'money-vs-cofounder', cat: 'balance', q: '투자 10억 vs 최강 공동창업자, 뭐 골라요?', follow: '최강 공동창업자는 어떤 사람이에요?' },
  { id: 'founder-type', cat: 'path', q: '같이 창업한다면 나는 CEO형? CTO형? 아니면 다른 역할?', follow: '그 역할이 제일 잘 맞았던 경험은요?' },
  { id: 'collab-tool', cat: 'tool', q: '팀 협업할 때 없으면 안 되는 툴은요?', follow: '팀에서 그 툴을 쓰게 된 이유는요?' },
  { id: 'ship-vs-polish', cat: 'balance', q: '일단 출시하고 고치기 vs 완벽하게 만들고 출시?', follow: '실제 우리 팀은 어느 쪽이었어요?' },
  { id: 'into-lately', cat: 'interest', q: '요즘 시간 가는 줄 모르고 빠져 있는 거 있어요?', follow: '그게 아이디어로 이어진 적 있어요?' },
  { id: 'startup-vs-school', cat: 'path', q: '지금 바로 창업 vs 대학·경험 쌓고 나서 창업?', follow: '그렇게 정한 계기가 있어요?' },
  { id: 'good-service', cat: 'tool', q: '“이거 진짜 잘 만들었다” 싶은 서비스 있어요?', follow: '어떤 점이 제일 좋았어요?' },
  { id: 'users-vs-paying', cat: 'balance', q: '무료 사용자 100만 명 vs 유료 고객 1,000명?', follow: '왜 그쪽을 골랐어요?' },
  { id: 'one-problem', cat: 'path', q: '평생 문제 하나만 풀 수 있다면 어떤 문제를 고를래요?', follow: '왜 그 문제예요?' },
  { id: 'info-source', cat: 'tool', q: '창업·개발 정보는 주로 어디서 얻어요?', follow: '하나만 추천해 줄래요?' },
  { id: 'next-teammate', cat: 'project', q: '지금 팀에 딱 한 명 더 데려올 수 있다면 어떤 역할?', follow: '그런 사람, 오늘 여기 와 있을까요?' },
  { id: 'role-model', cat: 'path', q: '닮고 싶은 창업가나 롤모델이 있어요?', follow: '그 사람의 어떤 점이요?' },
  { id: 'idea-vs-execution', cat: 'balance', q: '투자한다면 아이디어 좋은 팀 vs 실행력 좋은 팀?', follow: '오늘 본 팀 중엔 누가 그랬어요?' },
  { id: 'revenue-vs-award', cat: 'balance', q: '내 서비스로 첫 매출 10만 원 vs 창업대회 대상, 뭐가 더 짜릿해요?', follow: '지금 목표는 어느 쪽에 가까워요?' },
  { id: 'solo-vs-team', cat: 'balance', q: '혼자 빠르게 vs 팀으로 천천히, 어느 쪽이 맞아요?', follow: '팀으로 일할 때 내 역할은요?' },
  { id: 'today-pick', cat: 'today', q: '오늘 발표 중에 제일 기억에 남는 팀은요?', follow: '거기에 투자했어요?' },
];

export const questionById = (id) => QUESTIONS.find((q) => q.id === id);

// 커피챗 카드 순서: 두 사람마다 섞는다(앞 질문 몇 개에만 기록이 몰리는 것을 막기 위해).
// 같은 두 사람이면 누가 열어도, 다시 열어도 같은 순서라 서로 같은 질문을 주고받기 쉽다.
export function questionOrder(a, b) {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  let seed = (Math.imul(lo, 0x9e3779b1) ^ Math.imul(hi, 0x85ebca6b) ^ 0x5bd1e995) >>> 0;
  const rand = () => { // mulberry32
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const order = [...QUESTIONS];
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
