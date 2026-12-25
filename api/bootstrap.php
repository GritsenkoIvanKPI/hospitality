<?php
declare(strict_types=1);

const ROOT = __DIR__ . '/..';
$configFile = __DIR__ . '/config.php';
$CONFIG = require (is_file($configFile) ? $configFile : __DIR__ . '/config.sample.php');

require_once __DIR__ . '/lib/ExelyClient.php';
require_once __DIR__ . '/lib/Catalog.php';

function json_out($data, int $status = 200, int $maxAge = 0): void {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    header($maxAge > 0 ? "Cache-Control: public, max-age=$maxAge" : 'Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(string $message, int $status = 400): void {
    json_out(['error' => $message], $status);
}

function storage(string $name): string {
    global $CONFIG;
    $dir = $CONFIG['storage_dir'];
    if (!is_dir($dir)) mkdir($dir, 0750, true);
    return rtrim($dir, '/') . '/' . $name;
}

function read_json(string $file, $default = null) {
    if (!is_file($file)) return $default;
    $data = json_decode((string) file_get_contents($file), true);
    return $data ?? $default;
}

function write_json(string $file, $data): void {
    $tmp = $file . '.tmp';
    file_put_contents($tmp, json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT), LOCK_EX);
    rename($tmp, $file); // atomic swap: readers never see a half-written file
}
