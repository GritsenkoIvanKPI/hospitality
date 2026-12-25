<?php
declare(strict_types=1);

/**
 * Minimal Exely API client: Content API (catalog) + Search API (availability & prices).
 * Server-side only: credentials never reach the browser.
 */
final class ExelyClient
{
    private array $cfg;
    private string $tokenFile;

    public function __construct(array $cfg, string $tokenFile)
    {
        $this->cfg = $cfg;
        $this->tokenFile = $tokenFile;
    }

    public function content(): array
    {
        $path = str_replace('{id}', rawurlencode($this->cfg['property_id']), $this->cfg['content_path']);
        return $this->get($path, ['languageCode' => $this->cfg['language']]);
    }

    /** @param int[] $childAges */
    public function roomStays(string $arrival, string $departure, int $adults, array $childAges = []): array
    {
        $path = str_replace('{id}', rawurlencode($this->cfg['property_id']), $this->cfg['search_path']);
        $q = ['arrivalDate' => $arrival, 'departureDate' => $departure, 'adults' => $adults, 'currency' => $this->cfg['currency']];
        if ($childAges) $q['childAges'] = implode(',', $childAges);
        return $this->get($path, $q);
    }

    private function get(string $path, array $query = []): array
    {
        $url = rtrim($this->cfg['base_url'], '/') . $path . ($query ? '?' . http_build_query($query) : '');
        $headers = ['Accept: application/json'];
        if ($this->cfg['auth'] === 'apikey') $headers[] = 'X-API-KEY: ' . $this->cfg['api_key'];
        else $headers[] = 'Authorization: Bearer ' . $this->token();

        [$status, $body] = $this->request('GET', $url, $headers);
        if ($status === 401 && $this->cfg['auth'] === 'oauth') { // token expired early → refresh once
            @unlink($this->tokenFile);
            $headers[count($headers) - 1] = 'Authorization: Bearer ' . $this->token();
            [$status, $body] = $this->request('GET', $url, $headers);
        }
        if ($status === 429) throw new RuntimeException('Exely rate limit reached', 429);
        if ($status < 200 || $status >= 300) throw new RuntimeException("Exely HTTP $status", $status);
        $data = json_decode($body, true);
        if (!is_array($data)) throw new RuntimeException('Exely: invalid JSON');
        return $data;
    }

    private function token(): string
    {
        $cached = is_file($this->tokenFile) ? json_decode((string) file_get_contents($this->tokenFile), true) : null;
        if ($cached && ($cached['expires_at'] ?? 0) > time() + 60) return $cached['access_token'];

        [$status, $body] = $this->request('POST', $this->cfg['token_url'], ['Content-Type: application/x-www-form-urlencoded'], http_build_query([
            'grant_type' => 'client_credentials',
            'client_id' => $this->cfg['client_id'],
            'client_secret' => $this->cfg['client_secret'],
        ]));
        $data = json_decode($body, true);
        if ($status !== 200 || empty($data['access_token'])) throw new RuntimeException('Exely auth failed', 502);
        $data['expires_at'] = time() + (int) ($data['expires_in'] ?? 900);
        file_put_contents($this->tokenFile, json_encode($data), LOCK_EX);
        chmod($this->tokenFile, 0600);
        return $data['access_token'];
    }

    private function request(string $method, string $url, array $headers, ?string $body = null): array
    {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 15,
            CURLOPT_CONNECTTIMEOUT => 5,
        ]);
        if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
        $res = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($res === false) throw new RuntimeException('Exely unreachable', 503);
        return [$status, (string) $res];
    }
}
