<?php
/**
 * Copy to api/config.php on the server (never commit config.php).
 * Keys are generated in Exely admin → "API подключения" and must not be sent in chats/emails.
 */
return [
    'exely' => [
        'property_id'   => '502810',
        // Verify base URLs/auth against Exely dev-portal and "Exely PMS API Developer manual 1.6.0".
        'base_url'      => 'https://partner.tlintegration.com',
        'auth'          => 'oauth',            // 'oauth' (client credentials) | 'apikey'
        'token_url'     => 'https://partner.tlintegration.com/auth/token',
        'client_id'     => '',
        'client_secret' => '',
        'api_key'       => '',
        'content_path'  => '/api/content/v1/properties/{id}',
        'search_path'   => '/api/search/v1/properties/{id}/room-stays',
        'language'      => 'ru',               // Content API: 'en' or the property language only
        'currency'      => 'GEL',
    ],
    // Rate limits from Exely: 50 req/s, 200/min, 3000/h → we cache aggressively.
    'cache' => [
        'search_ttl'  => 300,   // 5 min per (dates, guests)
        'content_ttl' => 3600,  // sync hourly via cron
    ],
    'leads' => [
        'email_to'       => 'goodhost.service@gmail.com',
        'email_from'     => 'noreply@gudapart.ge',
        'telegram_bot'   => '',  // optional instant notification
        'telegram_chat'  => '',
        'crm_webhook'    => '',  // future CRM: every lead is POSTed here as JSON
    ],
    'storage_dir' => __DIR__ . '/../storage',
];
