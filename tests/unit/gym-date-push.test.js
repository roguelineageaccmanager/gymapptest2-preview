import {describe,expect,it} from 'vitest';
import {gymDatePayload} from '../../supabase/functions/chat-push/fcm.mjs';

describe('gym-date push presentation',()=>{
  const date = {date_id:'00000000-0000-4000-8000-000000000022',host_username:'@robin',starts_at:'2026-12-28T15:00:00Z',invite_only:true};
  const now = Date.parse('2026-12-28T14:30:00Z');
  it('uses the host name and notification photo',()=>{
    const url = 'https://test.supabase.co/functions/v1/chat-push?avatar=fixture';
    const {message} = gymDatePayload({...date,display_name:'Robin Lee'},'token',now,url);
    expect(message.notification).toEqual({title:'Robin Lee',body:'Invited you to the gym in 30 min · Tap to join',image:url});
    expect(message.webpush.notification.icon).toBe(url);
    expect(message.android.notification.image).toBe(url);
  });
  it('falls back to the plain username and app icon without an authorized photo',()=>{
    const {message} = gymDatePayload(date,'token',now,'https://example.invalid/photo');
    expect(message.notification.title).toBe('robin');
    expect(message.notification.image).toBeUndefined();
    expect(message.webpush.notification.icon).toMatch(/icon-192\.png$/);
  });
});
