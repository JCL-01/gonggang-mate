/**
 * 가짜 데이터 저장소 (메모리)
 * 앱을 새로고침하면 처음 상태로 돌아간다. Supabase 연결이 끝나면 이 폴더는 지운다.
 *
 * 테스트 계정: 이주찬 me@cau.ac.kr / password1 (처음부터 로그인된 상태)
 * 인증 코드: 123456
 * 시연 영상용으로 짰다: 게시글·공강은 앱을 켠 날 기준으로 만들어진다 (demoSchedule). 흐름은 src/api/README.md
 */
import type {
  Appointment,
  AppointmentMember,
  Block,
  ChatMember,
  ChatRoom,
  FreeSlot,
  GameRun,
  JoinRequest,
  Message,
  Post,
  Review,
  ReviewItemKey,
  TimeRange,
  User,
  Weekday,
} from '@/types/db';
import { SEED_PLACES } from '@/api/mock/placesData';
import { DAY_END, WEEKDAY_COUNT } from '@/constants/config';
import { kstMinutesOfDay, kstWeekday, minutesToTime, nextOccurrence, rangesToSlots, timeToMinutes } from '@/lib/time';

export const ME_ID = 'u-me';

let counter = 1000;
export function newId(prefix: string): string {
  counter += 1;
  return `${prefix}-${counter}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** 실제 서버처럼 약간 기다린다 (로딩 표시 확인용) */
export function delay(ms = 300): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 화면이 저장소 데이터를 직접 바꾸지 못하게 복사해서 돌려준다 */
export function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

const createdAt = '2026-10-25T00:00:00.000Z';

function user(id: string, nickname: string, gender: 'male' | 'female', bio: string, heart: number): User & { password: string } {
  return {
    id,
    school_id: 'cau',
    email: `${id}@cau.ac.kr`,
    password: 'password1',
    nickname,
    gender,
    bio,
    photo_url: null,
    heart_count: heart,
    created_at: createdAt,
  };
}

function freeSlots(userId: string, ranges: TimeRange[]): FreeSlot[] {
  return rangesToSlots(ranges).map((s) => ({ id: newId('fs'), user_id: userId, ...s }));
}

function post(id: string, authorId: string, category: Post['category'], title: string, content: string, range: TimeRange): Post {
  const { start_at, end_at } = nextOccurrence(range);
  return {
    id,
    author_id: authorId,
    category,
    title,
    content,
    weekday: range.weekday,
    start_time: range.start,
    end_time: range.end,
    start_at,
    end_at,
    status: 'open',
    created_at: createdAt,
  };
}

function minutesFromNow(min: number): string {
  return new Date(Date.now() + min * 60_000).toISOString();
}

/**
 * 시연용 시간표: 녹화하는 날 기준으로 '오늘' 내 공강과 게시글이 겹치게 만든다.
 * 오늘이 평일이고 지금부터 1시간 뒤 ~ 3시간이 21시 안에 들어가면 오늘, 아니면 다음 평일 12:00부터.
 * 다음 평일로 가는 경우(평일 저녁 등)에도 홈의 '오늘의 공강'은 보이게 오늘 공강을 따로 넣는다 (seed)
 */
function demoSchedule(now: Date = new Date()): { weekday: Weekday; at: (offsetMinutes: number) => string; isToday: boolean } {
  const today = kstWeekday(now);
  const base = Math.max(timeToMinutes('10:00'), Math.ceil((kstMinutesOfDay(now.toISOString()) + 60) / 30) * 30);
  const isToday = today < WEEKDAY_COUNT && base + 180 <= timeToMinutes(DAY_END);
  const weekday = (isToday ? today : today >= WEEKDAY_COUNT - 1 ? 0 : today + 1) as Weekday;
  const start = isToday ? base : timeToMinutes('12:00');
  return { weekday, at: (offset) => minutesToTime(start + offset), isToday };
}

/** 받은 후기 (대표 후기 상위 3개가 보이게). 누가 남겼는지는 화면에 나오지 않는다 */
function review(targetId: string, reviewerId: string, items: ReviewItemKey[]): Review {
  return {
    id: newId('rv'),
    appointment_id: 'a-history',
    reviewer_id: reviewerId,
    target_id: targetId,
    created_at: createdAt,
    communication: items.includes('communication'),
    on_time: items.includes('on_time'),
    kind_manner: items.includes('kind_manner'),
    ice_breaker: items.includes('ice_breaker'),
    meet_again: items.includes('meet_again'),
  };
}

function seed() {
  // 시연용 사용자: 나(이주찬) + 메이트 5명
  const users = [
    { ...user(ME_ID, '이주찬', 'male', '같이 밥 먹을 메이트 찾아요', 3), email: 'me@cau.ac.kr' },
    user('u-1', '신정훈', 'male', '초밥이면 어디든 좋아요', 5),
    user('u-2', '유연서', 'female', '혼밥은 이제 그만!', 4),
    user('u-3', '이서윤', 'female', '공강엔 무조건 맛집 탐방', 2),
    user('u-4', '김수린', 'female', '카페에서 과제하는 걸 좋아해요', 3),
    user('u-5', '최동현', 'male', '밥 먹고 캠퍼스 산책 좋아해요', 1),
  ];

  const day = demoSchedule();
  const today = kstWeekday();
  // 저녁 늦게 켜서 게시글이 다음 평일로 가도, 홈의 '오늘의 공강'이 비지 않게 오늘(평일이면) 공강도 넣는다
  const todayRange: TimeRange[] = !day.isToday && today < WEEKDAY_COUNT ? [{ weekday: today, start: '12:00', end: '15:00' }] : [];
  const otherDay = ((day.weekday + 2) % WEEKDAY_COUNT) as Weekday;
  const slots = [
    // 내 공강: 시연하는 날 3시간 + (필요하면 오늘) + 다른 요일 하나
    ...freeSlots(ME_ID, [
      { weekday: day.weekday, start: day.at(0), end: day.at(180) },
      ...todayRange,
      ...(otherDay !== today || day.isToday ? [{ weekday: otherDay, start: '13:00', end: '15:00' }] : []),
    ]),
    ...freeSlots('u-1', [{ weekday: day.weekday, start: day.at(0), end: day.at(60) }]),
    ...freeSlots('u-2', [{ weekday: day.weekday, start: day.at(0), end: day.at(120) }]),
  ];

  // 게시글: 모두 시연하는 날, 내 공강과 30분 이상 겹친다 (네 카테고리 모두 글이 보인다)
  const at = (minutesAgo: number) => minutesFromNow(-minutesAgo);
  const posts: Post[] = [
    { ...post('p-1', 'u-1', 'meal', '점심 초밥 드실 분', '정문 앞 기꾸스시 가실 분! 1인 1만 원 정도예요', { weekday: day.weekday, start: day.at(0), end: day.at(60) }), created_at: at(5) },
    { ...post('p-2', 'u-4', 'cafe', '카페에서 같이 과제해요', '조용한 카페에서 각자 과제하다가 수다도 조금 떨어요', { weekday: day.weekday, start: day.at(60), end: day.at(150) }), created_at: at(20) },
    { ...post('p-3', 'u-5', 'walk', '밥 먹고 캠퍼스 한 바퀴', '소화시킬 겸 가볍게 걸어요', { weekday: day.weekday, start: day.at(90), end: day.at(150) }), created_at: at(25) },
    { ...post('p-4', 'u-3', 'study', '도서관에서 같이 공부해요', '시험 기간이라 같이 집중해요. 중간에 커피 한 잔', { weekday: day.weekday, start: day.at(120), end: day.at(180) }), created_at: at(30) },
    { ...post('p-5', ME_ID, 'meal', '학식 같이 먹어요', '학생식당에서 가볍게 먹어요. 혼밥 탈출!', { weekday: day.weekday, start: day.at(30), end: day.at(90) }), created_at: at(40) },
  ];
  // 지난 약속용 게시물 (3일 전 최동현과 카페 → 약속카드에서 '완료 및 후기')
  const pastPost: Post = {
    ...post('p-old', 'u-5', 'cafe', '공강에 카페 모임', '지난 약속', { weekday: 0, start: '12:00', end: '13:00' }),
    start_at: minutesFromNow(-60 * 24 * 3),
    end_at: minutesFromNow(-60 * 24 * 3 + 60),
    status: 'confirmed',
  };
  // 다가오는 약속용 게시물 (내일 유연서와 덮밥 → 확정됨이라 매칭 목록에는 안 보임)
  const upcomingPost: Post = {
    ...post('p-up', 'u-2', 'meal', '덮밥 먹으러 가요', '상도덮밥 1인석', { weekday: ((kstWeekday() + 1) % 7) as Weekday, start: '12:00', end: '13:00' }),
    status: 'confirmed',
  };
  posts.push(pastPost, upcomingPost);

  const rooms: ChatRoom[] = posts.map((p) => ({
    id: `r-${p.id.slice(2)}`,
    kind: 'post' as const,
    post_id: p.id,
    host_id: p.author_id,
    direct_key: null,
    created_at: p.created_at,
  }));

  const members: ChatMember[] = [
    ...rooms.map((r) => ({ room_id: r.id, user_id: r.host_id, joined_at: createdAt, last_read_message_id: null })),
    // 내 글(학식) 방에 유연서가 들어와 있다
    { room_id: 'r-5', user_id: 'u-2', joined_at: at(30), last_read_message_id: null },
    { room_id: 'r-old', user_id: ME_ID, joined_at: createdAt, last_read_message_id: null },
    { room_id: 'r-up', user_id: ME_ID, joined_at: createdAt, last_read_message_id: null },
  ];

  const joinRequests: JoinRequest[] = [
    // 내 방(r-5)에 이서윤이 채팅 요청을 보낸 상태 → 방장인 내가 수락 (수락하면 3명이라 미니게임 추첨 가능)
    { id: 'jr-1', room_id: 'r-5', requester_id: 'u-3', status: 'pending', created_at: at(10), decided_at: null },
  ];

  const messages: Message[] = [
    { id: 'm-1', room_id: 'r-5', sender_id: null, type: 'system', body: '유연서님이 채팅방에 들어왔어요', payload: null, sender_deleted: false, created_at: at(30) },
    { id: 'm-2', room_id: 'r-5', sender_id: 'u-2', type: 'text', body: '안녕하세요! 학식 좋아요 😊', payload: null, sender_deleted: false, created_at: at(29) },
    { id: 'm-3', room_id: 'r-5', sender_id: ME_ID, type: 'text', body: '반가워요! 한두 명 더 모이면 같이 가요', payload: null, sender_deleted: false, created_at: at(28) },
    { id: 'm-4', room_id: 'r-up', sender_id: null, type: 'system', body: '약속이 확정되었어요', payload: null, sender_deleted: false, created_at: at(120) },
    { id: 'm-5', room_id: 'r-up', sender_id: 'u-2', type: 'text', body: '내일 정문에서 만나요!', payload: null, sender_deleted: false, created_at: at(115) },
    { id: 'm-6', room_id: 'r-old', sender_id: null, type: 'system', body: '약속 시간이 끝났어요. 약속카드의 \'완료 및 후기\'에서 후기를 남겨 주세요', payload: null, sender_deleted: false, created_at: minutesFromNow(-60 * 24 * 3 + 65) },
  ];

  const appointments: Appointment[] = [
    { id: 'a-up', room_id: 'r-up', post_id: 'p-up', start_at: upcomingPost.start_at, end_at: upcomingPost.end_at, place: '상도덮밥', activity: '식사 · 덮밥 먹으러 가요', status: 'confirmed', created_by: 'u-2', created_at: createdAt },
    { id: 'a-old', room_id: 'r-old', post_id: 'p-old', start_at: pastPost.start_at, end_at: pastPost.end_at, place: '정문 근처 카페', activity: '카페 · 공강에 카페 모임', status: 'done', created_by: 'u-5', created_at: createdAt },
  ];

  const appointmentMembers: AppointmentMember[] = [
    { appointment_id: 'a-up', user_id: 'u-2', notified_at: null, seen_at: null, canceled_at: null },
    { appointment_id: 'a-up', user_id: ME_ID, notified_at: null, seen_at: null, canceled_at: null },
    { appointment_id: 'a-old', user_id: 'u-5', notified_at: null, seen_at: createdAt, canceled_at: null },
    { appointment_id: 'a-old', user_id: ME_ID, notified_at: null, seen_at: createdAt, canceled_at: null },
  ];

  // 메이트 정보에 하트·대표 후기가 보이게 받은 후기를 넣어 둔다
  const reviews: Review[] = [
    review('u-2', 'u-1', ['communication', 'kind_manner', 'meet_again']),
    review('u-2', 'u-3', ['communication', 'kind_manner', 'on_time', 'meet_again']),
    review('u-2', 'u-4', ['communication', 'ice_breaker', 'kind_manner']),
    review('u-2', 'u-5', ['communication', 'on_time']),
    review('u-1', 'u-2', ['ice_breaker', 'meet_again', 'communication']),
    review('u-1', 'u-4', ['ice_breaker', 'meet_again', 'kind_manner']),
    review('u-1', 'u-3', ['ice_breaker', 'on_time']),
    review('u-3', 'u-2', ['kind_manner', 'on_time', 'communication']),
    review('u-3', 'u-1', ['kind_manner', 'meet_again']),
    review('u-4', 'u-2', ['on_time', 'kind_manner', 'communication']),
    review('u-4', 'u-5', ['on_time', 'meet_again']),
    review('u-5', 'u-4', ['kind_manner', 'on_time', 'meet_again']),
    review(ME_ID, 'u-2', ['communication', 'kind_manner', 'meet_again']),
    review(ME_ID, 'u-1', ['communication', 'on_time', 'ice_breaker']),
    review(ME_ID, 'u-4', ['kind_manner', 'meet_again']),
  ];

  return {
    users,
    session: { userId: ME_ID as string | null },
    // 마지막 활동 시각(ms). 최동현만 오래전, 나머지는 지금 활동 중
    activeAt: { [ME_ID]: Date.now(), 'u-1': Date.now(), 'u-2': Date.now(), 'u-3': Date.now(), 'u-4': Date.now(), 'u-5': Date.now() - 60 * 60_000 } as Record<string, number>,
    pendingEmailCodes: new Map<string, string>(),
    verifiedEmails: new Set<string>(),
    freeSlots: slots,
    posts,
    rooms,
    members,
    joinRequests,
    messages,
    appointments,
    appointmentMembers,
    reviews,
    blocks: [] as Block[],
    places: SEED_PLACES,
    gameRuns: [] as GameRun[],
  };
}

export const db = seed();

// ── 실시간 메시지 흉내 ──
type Listener = (message: Message) => void;
const listeners = new Map<string, Set<Listener>>();

export function emitMessage(message: Message) {
  listeners.get(message.room_id)?.forEach((fn) => fn(copy(message)));
}

export function addMessageListener(roomId: string, fn: Listener): () => void {
  if (!listeners.has(roomId)) listeners.set(roomId, new Set());
  listeners.get(roomId)!.add(fn);
  return () => listeners.get(roomId)?.delete(fn);
}

/** 시스템 메시지 추가 ("OO님이 들어왔어요" 등) */
export function addSystemMessage(roomId: string, body: string): Message {
  const message: Message = { id: newId('m'), room_id: roomId, sender_id: null, type: 'system', body, payload: null, sender_deleted: false, created_at: nowIso() };
  db.messages.push(message);
  emitMessage(message);
  return message;
}
