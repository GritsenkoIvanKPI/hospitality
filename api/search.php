<?php
/**
 * GET /api/search.php?arrival=YYYY-MM-DD&departure=YYYY-MM-DD&adults=2&children=0
 * → { arrival, departure, nights, currency, results: { <apartmentId>: { available, total, perNight } } }
 * Same shape as the front-end mock (assets/js/core/api.js).
 */
require __DIR__ . '/bootstrap.php';

$arrival = $_GET['arrival'] ?? '';
$departure = $_GET['departure'] ?? '';
$adults = max(1, min(12, (int) ($_GET['adults'] ?? 2)));
$children = max(0, min(8, (int) ($_GET['children'] ?? 0)));
$re = '/^\d{4}-\d{2}-\d{2}$/';
if (!preg_match($re, $arrival) || !preg_match($re, $departure)) fail('Invalid dates');
$a = new DateTimeImmutable($arrival);
$d = new DateTimeImmutable($departure);
$today = new DateTimeImmutable('today');
if ($a < $today || $d <= $a || $a->diff($d)->days > 60) fail('Invalid range');
$nights = $a->diff($d)->days;

$cacheFile = storage("search-$arrival-$departure-$adults-$children.json");
$cached = read_json($cacheFile);
if ($cached && ($cached['_ts'] ?? 0) > time() - $CONFIG['cache']['search_ttl']) { unset($cached['_ts']); json_out($cached, 200, 120); }

$catalog = read_json(storage('apartments.json')) ?? read_json(ROOT . '/data/apartments.json');
$byRoomType = [];
foreach ($catalog['items'] ?? [] as $apt) $byRoomType[$apt['exelyRoomTypeId']] = $apt;

try {
    $client = new ExelyClient($CONFIG['exely'], storage('exely-token.json'));
    // Child ages are unknown on our form: Exely needs ages → we send 7 as a neutral default; the module asks exact ages.
    $resp = $client->roomStays($arrival, $departure, $adults, array_fill(0, $children, 7));
} catch (Throwable $e) {
    fail('Availability is temporarily unavailable', 502);
}

$results = [];
foreach ($byRoomType as $rt => $apt) {
    $results[$apt['id']] = ['available' => false, 'reason' => ($adults + $children) > ($apt['maxGuests'] ?? 99) ? 'capacity' : 'booked'];
}
foreach ($resp['roomStays'] ?? [] as $stay) {
    $rt = (string) ($stay['roomType']['id'] ?? '');
    if (!isset($byRoomType[$rt])) continue;
    $total = (float) ($stay['total']['priceAfterTax'] ?? $stay['total']['priceBeforeTax'] ?? 0);
    $id = $byRoomType[$rt]['id'];
    // keep the cheapest rate plan offered on the official site
    if (empty($results[$id]['available']) || $total < $results[$id]['total']) {
        $results[$id] = ['available' => true, 'total' => round($total), 'perNight' => round($total / max(1, $nights))];
    }
}

$out = ['arrival' => $arrival, 'departure' => $departure, 'nights' => $nights, 'currency' => $CONFIG['exely']['currency'], 'results' => $results, 'source' => 'exely'];
write_json($cacheFile, $out + ['_ts' => time()]);
json_out($out, 200, 120);
