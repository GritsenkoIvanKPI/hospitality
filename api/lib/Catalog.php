<?php
declare(strict_types=1);

/**
 * Normalizes Exely Content API room types into the site's apartment model and merges
 * site-managed fields (data/overlay.json: building, type, video, number, publish flag).
 *
 * Exely field names below follow the Content API shape we expect; verify against the
 * live response on the first sync and adjust the map() function only.
 */
final class Catalog
{
    public static function fromContent(array $content, array $overlay, string $currency): array
    {
        $items = [];
        foreach ($content['roomTypes'] ?? [] as $rt) {
            $id = (string) ($rt['id'] ?? '');
            if ($id === '') continue;
            $o = $overlay[$id] ?? [];
            if (($o['published'] ?? true) === false) continue;
            $items[] = self::map($rt, $o);
        }
        return ['source' => 'exely', 'syncedAt' => gmdate('c'), 'currency' => $currency, 'items' => $items];
    }

    private static function map(array $rt, array $o): array
    {
        $name = (string) ($rt['name'] ?? '');
        $slug = $o['slug'] ?? self::slug(($o['building'] ?? '') . '-' . ($o['number'] ?? $rt['id']));
        $occ = $rt['occupancy'] ?? [];
        return [
            'id'              => $slug,
            'exelyRoomTypeId' => (string) $rt['id'],
            'slug'            => $slug,
            'published'       => true,
            'title'           => $o['title'] ?? $name,
            'number'          => $o['number'] ?? '',
            'building'        => $o['building'] ?? null,         // site-managed
            'type'            => $o['type'] ?? self::guessType($rt), // studio | 1br | 2br | cottage
            'maxGuests'       => (int) (($occ['adultBed'] ?? 0) + ($occ['extraBed'] ?? 0)) ?: (int) ($o['maxGuests'] ?? 2),
            'bedrooms'        => (int) ($o['bedrooms'] ?? 0),
            'beds'            => $o['beds'] ?? '',
            'area'            => (float) ($rt['size']['value'] ?? $o['area'] ?? 0),
            'floor'           => $o['floor'] ?? null,
            'description'     => (string) ($rt['description'] ?? ''),
            'amenities'       => array_values(array_map(fn ($a) => $a['code'] ?? $a['name'] ?? '', $rt['amenities'] ?? [])),
            'photos'          => array_values(array_map(fn ($i) => $i['url'] ?? '', $rt['images'] ?? [])),
            'video'           => $o['video'] ?? null,            // YouTube, site-managed
            'priceFrom'       => $o['priceFrom'] ?? null,        // refreshed by cron from Search API
        ];
    }

    private static function guessType(array $rt): string
    {
        $n = mb_strtolower(($rt['name'] ?? '') . ' ' . ($rt['categoryCode'] ?? ''));
        if (str_contains($n, 'studio') || str_contains($n, 'студи')) return 'studio';
        if (preg_match('/(2|two|две|двумя)\s*(bed|спал)/u', $n)) return '2br';
        if (str_contains($n, 'cottage') || str_contains($n, 'коттедж')) return 'cottage';
        return '1br';
    }

    public static function slug(string $s): string
    {
        $s = mb_strtolower(trim($s));
        $s = preg_replace('/[^a-z0-9]+/u', '-', $s);
        return trim((string) $s, '-');
    }
}
