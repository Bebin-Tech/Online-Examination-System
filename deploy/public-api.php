<?php

declare(strict_types=1);

// Installed as public_html/api/v1/index.php; private is a sibling of public_html.
// Never resolve this location from a query parameter or request header.
require dirname(__DIR__, 3) . '/private/commerce/backend/public/index.php';
