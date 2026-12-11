<?php
require_once __DIR__ . '/../lib/helpers.php';
session_start_once();
$_SESSION = [];
session_destroy();
header('Location: login.php');
