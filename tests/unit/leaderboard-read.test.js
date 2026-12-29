import { beforeEach, expect, test, vi } from 'vitest';
import { loadLeaderboard } from '../../js/cloud/social.js';
import { supabase } from '../../js/cloud/client.js';
import { account } from '../../js/cloud/sync.js';

vi.mock('../../js/cloud/sync.js', () => ({account:{}}));
vi.mock('../../js/cloud/client.js', () => ({
  supabase: {rpc:vi.fn(), from:vi.fn()},
  errorText: error => error.message,
  isMissingSchema: error => ['PGRST202','42703'].includes(error?.code),
}));

const aggregate = 'user_id,sets_count:rank_details->sets_count';
const friend = userId => ({userId,username:'friend-' + userId});
const summary = (user_id,workouts_count = 1) => ({user_id, workouts_count, rank_score:320});
const count = (user_id,sets_count) => ({user_id, sets_count});
const read = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  account.user = {id:'me'};
  account.profile = {username:'self'};
  supabase.from.mockImplementation(table => ({
    select: columns => ({in:(key, ids) => read(table, columns, key, ids)}),
  }));
});

test('only asks for aggregates for opted-in members, preserves real zeros and matches by ID', async () => {
  supabase.rpc.mockResolvedValue({data:[summary('me',0),summary('a'),summary('opted-out',null),summary('public')]});
  read.mockResolvedValue({data:[count('public',999),count('a',12),count('me',0)]});
  const result = await loadLeaderboard([friend('a'),friend('opted-out'),friend('removed')]);
  expect(supabase.rpc).toHaveBeenCalledWith('friend_summaries',{member_ids:['me','a','opted-out','removed']});
  expect(read.mock.calls).toEqual([['leaderboard_stats',aggregate,'user_id',['me','a']]]);
  expect(result).toEqual({error:'',data:[{...summary('me',0),sets_count:0},{...summary('a'),sets_count:12}]});
});

test('an empty board or a denied summary never probes for set totals', async () => {
  supabase.rpc.mockResolvedValueOnce({data:[summary('me',null),summary('public')]})
    .mockResolvedValueOnce({error:{code:'42501',message:'Denied'}});
  expect((await loadLeaderboard([])).data).toEqual([]);
  expect((await loadLeaderboard([])).error).toBe('Denied');
  expect(supabase.from).not.toHaveBeenCalled();
});

test('missing or malformed set totals cannot turn into a score', async () => {
  const bad = [null,-1,2.1,'30',true,Number.MAX_SAFE_INTEGER+1];
  const friends = [...bad,undefined].map((_,i) => friend(String(i)));
  supabase.rpc.mockResolvedValue({data:friends.map(f => summary(f.userId))});
  read.mockResolvedValue({data:bad.map((value,i) => count(String(i),value))});
  const result = await loadLeaderboard(friends);
  expect(result.data).toEqual(friends.map(f => ({...summary(f.userId),sets_count:null})));
});

test('old schema and transient failures preserve the other leaderboard metrics', async () => {
  supabase.rpc.mockResolvedValue({data:[summary('me')]});
  read.mockResolvedValueOnce({error:{code:'42703'}})
    .mockResolvedValueOnce({error:{code:'PGRST204'}})
    .mockRejectedValueOnce(new Error('Network failed'));
  for (let i=0; i<3; i++) {
    expect(await loadLeaderboard([])).toEqual({error:'',data:[{...summary('me'),sets_count:null}]});
  }
});

test('legacy summaries still require a published row', async () => {
  supabase.rpc.mockResolvedValue({error:{code:'42703'}});
  read.mockResolvedValueOnce({data:[summary('a'),summary('stranger')]})
    .mockResolvedValueOnce({data:[count('a',15)]});
  const board = await loadLeaderboard([friend('a'),friend('b')]);
  expect(read.mock.calls).toEqual([
    ['leaderboard_stats','user_id,workouts_count,volume_kg_reps','user_id',['me','a','b']],
    ['leaderboard_stats',aggregate,'user_id',['a']],
  ]);
  expect(board.data).toEqual([{...summary('a'),username:'friend-a',sets_count:15}]);
});

test('a large list reads bounded batches and matches each count to its member', async () => {
  const ids = Array.from({length:95}, (_,i) => String(i));
  supabase.rpc.mockResolvedValue({data:ids.map(id => summary(id))});
  read.mockImplementation(async (_table,_columns,_key,batch) => ({
    data:batch.map(id => count(id,Number(id))).reverse(),
  }));
  const result = await loadLeaderboard(ids.map(friend));
  expect(supabase.rpc.mock.calls.map(([,args]) => args.member_ids.length)).toEqual([40,40,16]);
  expect(supabase.rpc.mock.calls.flatMap(([,args]) => args.member_ids)).toEqual(['me',...ids]);
  expect(read.mock.calls.map(call => call[3].length)).toEqual([40,40,15]);
  expect(result.data.map(row => row.sets_count)).toEqual(ids.map(Number));
});

test('a switched account discards results and prevents follow-up queries', async () => {
  const ids = Array.from({length:50}, (_,i) => String(i));
  const data = ids.map(id => summary(id));
  supabase.rpc.mockImplementationOnce(async () => {
    account.user = null;
    return {data};
  }).mockResolvedValue({data});
  expect((await loadLeaderboard(ids.map(friend))).data).toBeNull();
  expect(read).not.toHaveBeenCalled();
  account.user = {id:'me'};
  read.mockImplementationOnce(async () => {
    account.user = {id:'other'};
    return {data:ids.map(id => count(id,2))};
  });
  expect(await loadLeaderboard(ids.map(friend))).toMatchObject({data:null,error:'The account changed.'});
  expect(read).toHaveBeenCalledTimes(1);
});

test('if both summary functions are missing, the table fallback stays scoped to the board', async () => {
  const missing = {error:{code:'PGRST202'}};
  const legacyRead = vi.fn().mockResolvedValue(missing);
  supabase.rpc.mockResolvedValueOnce(missing).mockReturnValueOnce({in:legacyRead});
  read.mockResolvedValueOnce({data:[summary('a'),summary('stranger')]})
    .mockResolvedValueOnce({data:[count('a',12)]});
  const board = await loadLeaderboard([friend('a')]);
  expect(supabase.rpc.mock.calls).toEqual([
    ['friend_summaries',{member_ids:['me','a']}],
    ['friend_summaries'],
  ]);
  expect(legacyRead).toHaveBeenCalledWith('user_id',['me','a']);
  expect(read.mock.calls[0][3]).toEqual(['me','a']);
  expect(board.data).toEqual([{...summary('a'),username:'friend-a',sets_count:12}]);
});
