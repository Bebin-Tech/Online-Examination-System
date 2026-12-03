<?php

declare(strict_types=1);

namespace App\Utils;

final class DownloadResponse extends Response
{
    public function __construct(
        private readonly string $content,
        private readonly string $contentType,
        private readonly string $filename
    ) {
        parent::__construct();
    }

    public function send(): void
    {
        http_response_code(200);
        header('Content-Type: ' . $this->contentType);
        header('Content-Disposition: attachment; filename="' . $this->filename . '"');
        header('Content-Length: ' . strlen($this->content));
        echo $this->content;
    }
}
