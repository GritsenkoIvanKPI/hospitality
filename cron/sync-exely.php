<?php
/**
 * Hourly sync: Exely Content API → storage/apartments.json (+ "from" prices via Search API).
 * crontab:  7 * * * *  php /path/to/site/cron/sync-exely.php >> /path/to/site/storage/sync.log 2>&1
 * New apartments published in Exely appear on the site automatically after the next run.
 */
if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }
require __DIR__ . '/../api/bootstrap.php';

$client = new ExelyClient($CONFIG['exely'], storage('exely-token.json'));
$overlay = read_json(ROOT . '/data/overlay.json', []);
unset($overlay['_comment']);

try {
    $content = $client->content();
    $catalog = Catalog::fromContent($content, $overlay, $CONFIG['exely']['currency']);

    // "from" price: cheapest night over the next 2 weeks for 2 adults (1 Search API call per night window).
    $from = [];
    $start = new DateTimeImmutable('tomorrow');
    for ($i = 0; $i < 14; $i += 2) {
        $a = $start->modify("+$i days");
        $resp = $client->roomStays($a->format('Y-m-d'), $a->modify('+1 day')->format('Y-m-d'), 2);
        foreach ($resp['roomStays'] ?? [] as $s) {
            $rt = (string) ($s['roomType']['id'] ?? '');
            $p = (float) ($s['total']['priceAfterTax'] ?? 0);
            if ($rt && $p > 0) $from[$rt] = isset($from[$rt]) ? min($from[$rt], $p) : $p;
        }
        usleep(400000); // stay far below 200 req/min
    }
    foreach ($catalog['items'] as &$it) {
        if (isset($from[$it['exelyRoomTypeId']])) $it['priceFrom'] = (int) round($from[$it['exelyRoomTypeId']]);
    }
    unset($it);

    write_json(storage('apartments.json'), $catalog);
    echo gmdate('c') . ' synced ' . count($catalog['items']) . " apartments\n";
} catch (Throwable $e) {
    // keep the previous catalog online; just log
    fwrite(STDERR, gmdate('c') . ' sync failed: ' . $e->getMessage() . "\n");
    exit(1);
}
