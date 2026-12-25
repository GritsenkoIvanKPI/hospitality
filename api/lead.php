<?php
/**
 * POST /api/lead.php — one form module for every request on the site.
 * Body: { type: transfer|service|product|sale|owner|contact, payload: {...}, page, ts }
 * Anti-spam: honeypot field `website`, minimum fill time, per-IP rate limit.
 * Delivery: storage/leads/*.json + e-mail + optional Telegram + optional CRM webhook.
 */
require __DIR__ . '/bootstrap.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Method not allowed', 405);

$in = json_decode((string) file_get_contents('php://input'), true);
$types = ['transfer', 'service', 'product', 'sale', 'owner', 'contact'];
if (!is_array($in) || !in_array($in['type'] ?? '', $types, true)) fail('Unknown request type');
$p = is_array($in['payload'] ?? null) ? $in['payload'] : [];

if (!empty($p['website'])) json_out(['ok' => true]);                       // honeypot: pretend success
if (isset($in['ts']) && (time() * 1000 - (int) $in['ts']) < 2500) fail('Too fast', 429);

$ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$rlFile = storage('rl-' . md5($ip) . '.json');
$hits = array_filter(read_json($rlFile, []), fn ($t) => $t > time() - 3600);
if (count($hits) >= 10) fail('Too many requests', 429);
$hits[] = time();
write_json($rlFile, array_values($hits));

$name = trim((string) ($p['name'] ?? ''));
$contact = trim((string) ($p['phone'] ?? $p['email'] ?? $p['whatsapp'] ?? ''));
if ($name === '' || $contact === '') fail('Name and contact are required');

$clean = [];
foreach ($p as $k => $v) {
    if (!is_scalar($v) || $k === 'website') continue;
    $clean[preg_replace('/[^a-z0-9_]/i', '', (string) $k)] = mb_substr(trim((string) $v), 0, 2000);
}
$lead = ['id' => date('Ymd-His') . '-' . bin2hex(random_bytes(3)), 'type' => $in['type'], 'page' => mb_substr((string) ($in['page'] ?? ''), 0, 200), 'data' => $clean, 'createdAt' => gmdate('c'), 'status' => 'new'];

$dir = storage('leads');
if (!is_dir($dir)) mkdir($dir, 0750, true);
write_json("$dir/{$lead['id']}.json", $lead);

$c = $CONFIG['leads'];
$text = "Заявка: {$lead['type']} ({$lead['id']})\n" . implode("\n", array_map(fn ($k, $v) => "$k: $v", array_keys($clean), $clean));
if ($c['email_to']) {
    @mail($c['email_to'], '=?UTF-8?B?' . base64_encode('Gudapart: новая заявка, ' . $lead['type']) . '?=', $text,
        "From: {$c['email_from']}\r\nContent-Type: text/plain; charset=utf-8");
}
$post = function (string $url, array $body) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => json_encode($body, JSON_UNESCAPED_UNICODE), CURLOPT_HTTPHEADER => ['Content-Type: application/json'], CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 5]);
    curl_exec($ch); curl_close($ch);
};
if ($c['telegram_bot'] && $c['telegram_chat']) $post("https://api.telegram.org/bot{$c['telegram_bot']}/sendMessage", ['chat_id' => $c['telegram_chat'], 'text' => $text]);
if ($c['crm_webhook']) $post($c['crm_webhook'], $lead);

json_out(['ok' => true, 'id' => $lead['id']]);
