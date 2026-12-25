<?php
/** GET /api/settings.php → contacts & socials (single source, edited in the admin panel). */
require __DIR__ . '/bootstrap.php';
$data = read_json(storage('settings.json')) ?? read_json(ROOT . '/data/settings.json');
unset($data['_comment']);
json_out($data, 200, 600);
