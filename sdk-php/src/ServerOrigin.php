<?php

declare(strict_types=1);

namespace HaakCo\Custd;

/** @internal The scheme, host and port of a Custd server. Only a local server may use plain HTTP. */
final readonly class ServerOrigin
{
    private function __construct(public string $scheme, public string $authority)
    {
    }

    /** Null for a URL with credentials, a path, a query or a fragment, and for plain HTTP to another machine. */
    public static function parse(string $baseUrl): ?self
    {
        $url = parse_url($baseUrl);
        $local = in_array($url['host'] ?? '', ['localhost', '127.0.0.1', '[::1]', 'host.docker.internal'], true);
        if (! is_array($url) || ! isset($url['host'])
            || (($url['scheme'] ?? '') !== 'https' && ! (($url['scheme'] ?? '') === 'http' && $local))
            || isset($url['user']) || isset($url['pass']) || isset($url['query']) || isset($url['fragment'])
            || ! in_array($url['path'] ?? '', ['', '/'], true)
        ) {
            return null;
        }

        return new self($url['scheme'], $url['host'].(isset($url['port']) ? ':'.$url['port'] : ''));
    }

    public function url(string $path): string
    {
        return $this->scheme.'://'.$this->authority.$path;
    }
}
