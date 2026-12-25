<?php
/** GET /api/apartments.php → published apartments (synced from Exely by cron). */
require __DIR__ . '/bootstrap.php';
$data = read_json(storage('apartments.json')) ?? read_json(ROOT . '/data/apartments.json');
if (!$data) fail('Catalog not synced yet', 503);
json_out($data, 200, 300);
