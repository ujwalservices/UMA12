import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDeviceCommand } from './deviceCommands';

test('parses Hinglish navigation command to tax tab', () => {
  const res = parseDeviceCommand('Tax report kholo');
  assert.equal(res.type, 'navigate');
  assert.equal(res.targetTab, 'tax');
});

test('parses tax estimate command with lakh multiplier', () => {
  const res = parseDeviceCommand('tax calculate karo 15.5 lakh');
  assert.equal(res.type, 'tax_estimate');
  assert.equal(res.targetTab, 'tax');
  assert.equal(res.amount, 1_550_000);
});

test('parses task creation and completion commands', () => {
  const add = parseDeviceCommand('add task: Submit quarterly GST return');
  assert.equal(add.type, 'add_task');
  assert.equal(add.payload, 'Submit quarterly GST return');

  const done1 = parseDeviceCommand('task complete karo: GST return');
  assert.equal(done1.type, 'complete_task');
  assert.equal(done1.payload, 'GST return');

  const done2 = parseDeviceCommand('GST return wala kaam ho gaya');
  assert.equal(done2.type, 'complete_task');
  assert.equal(done2.payload, 'GST return');
});

test('parses outfit personalization, memory, wallpaper, and offline timer', () => {
  const outfit = parseDeviceCommand('red saree pehno', 'royal');
  assert.equal(outfit.type, 'change_outfit');
  assert.equal(outfit.outfitId, 'festive');

  const mem = parseDeviceCommand('yaad rakhna Ujwal prefers short answers');
  assert.equal(mem.type, 'learn_memory');
  assert.equal(mem.payload, 'Ujwal prefers short answers');

  const wall = parseDeviceCommand('live wallpaper mode');
  assert.equal(wall.type, 'wallpaper_mode');

  const timer = parseDeviceCommand('timer lagao 5 min');
  assert.equal(timer.type, 'start_timer');
  assert.equal(timer.amount, 300);

  const math = parseDeviceCommand('18% of 45000');
  assert.equal(math.type, 'offline_math');
  assert.equal(math.amount, 8100);
});

test('parses safe dialer and mute commands', () => {
  assert.equal(parseDeviceCommand('call +91 9876543210').type, 'dial');
  const mute = parseDeviceCommand('voice band karo');
  assert.equal(mute.type, 'toggle_voice');
  assert.equal(mute.payload, 'off');
});

test('parses dance, wave, and stop motion commands', () => {
  assert.equal(parseDeviceCommand('dance karo Uma').type, 'dance');
  assert.equal(parseDeviceCommand('nacho').type, 'dance');
  assert.equal(parseDeviceCommand('stop dancing').type, 'stop_motion');
  assert.equal(parseDeviceCommand('wave karo').type, 'wave');
});

test('parses WhatsApp, call contact, SMS, and app launcher voice commands', () => {
  const wa = parseDeviceCommand('open WhatsApp send msg hello to brother');
  assert.equal(wa.type, 'whatsapp');
  assert.equal(wa.payload, 'hello');
  assert.equal(wa.target, 'brother');

  const waShort = parseDeviceCommand('WhatsApp brother hi bro');
  assert.equal(waShort.type, 'whatsapp');
  assert.equal(waShort.target, 'brother');
  assert.equal(waShort.payload, 'hi bro');

  const callEn = parseDeviceCommand('make a call to my brother');
  assert.equal(callEn.type, 'call_contact');
  assert.equal(callEn.target, 'brother');

  const callHi = parseDeviceCommand('bhai ko call lagao');
  assert.equal(callHi.type, 'call_contact');
  assert.equal(callHi.target, 'bhai');

  const sms = parseDeviceCommand('sms brother I am coming');
  assert.equal(sms.type, 'sms');
  assert.equal(sms.target, 'brother');
  assert.equal(sms.payload, 'I am coming');

  const yt = parseDeviceCommand('play Arijit Singh on YouTube');
  assert.equal(yt.type, 'open_app');
  assert.equal(yt.target, 'youtube');
  assert.equal(yt.payload, 'Arijit Singh');
});

test('parses flashlight on and off voice commands', () => {
  const on = parseDeviceCommand('torch chalu karo');
  assert.equal(on.type, 'flashlight');
  assert.equal(on.payload, 'on');

  const off = parseDeviceCommand('turn flashlight off');
  assert.equal(off.type, 'flashlight');
  assert.equal(off.payload, 'off');
});

test('parses Google Workspace, Microsoft 365, and web surf voice commands', () => {
  const g = parseDeviceCommand('open google drive');
  assert.equal(g.type, 'open_hub');
  assert.equal(g.targetTab, 'apps');
  assert.equal(g.target, 'google');

  const ms = parseDeviceCommand('excel kholo');
  assert.equal(ms.type, 'open_hub');
  assert.equal(ms.targetTab, 'apps');
  assert.equal(ms.target, 'microsoft');

  const surf = parseDeviceCommand('surf latest GST rules 2026');
  assert.equal(surf.type, 'web_surf');
  assert.equal(surf.target, 'browser');
  assert.equal(surf.payload, 'latest GST rules 2026');

  const urlBrowse = parseDeviceCommand('browse https://example.com');
  assert.equal(urlBrowse.type, 'web_surf');
  assert.equal(urlBrowse.payload, 'https://example.com');
});

test('returns none for regular conversation prompts', () => {
  const res = parseDeviceCommand('Explain RAG architecture with a Python example');
  assert.equal(res.type, 'none');
});
