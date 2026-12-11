<?php
/** Admin login. Default account: admin / Smash@2026 (change it in Settings). */
require_once __DIR__ . '/../lib/helpers.php';
require_once __DIR__ . '/../lib/layout.php';

session_start_once();
if (is_admin()) { header('Location: index.php'); exit; }

$error = '';
$user = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $user = trim($_POST['username'] ?? '');
    $pass = (string)($_POST['password'] ?? '');
    try {
        $row = q('SELECT id, username, password_hash FROM admins WHERE username = ?', [$user])->fetch();
        if ($row && password_verify($pass, $row['password_hash'])) {
            session_regenerate_id(true);
            $_SESSION['admin_id'] = (int)$row['id'];
            $_SESSION['admin_user'] = $row['username'];
            header('Location: index.php');
            exit;
        }
        $error = 'Wrong username or password.';
        usleep(400000); // slow down guessing
    } catch (Throwable $e) {
        $error = 'Cannot reach the database. Start MySQL in the XAMPP Control Panel.';
    }
}
?>
<!doctype html>
<html lang="en" <?= theme_attrs() ?>>
<head><?php page_head('Admin login', '..'); ?></head>
<body>
<main class="auth">
  <form class="auth-card glass" method="post" autocomplete="on">
    <a class="brand" href="../index.php"><?= brand_mark() ?><span class="brand-name">SMASH<b>COURT</b></span></a>
    <h1 class="display">Admin</h1>
    <p class="dim" style="margin:0 0 22px">Monitor the court, control the light and fan, and manage bookings.</p>
    <div class="stack" style="gap:14px">
      <div class="field">
        <label for="u">Username</label>
        <input class="input" id="u" name="username" value="<?= h($user) ?>" autocomplete="username" required autofocus>
      </div>
      <div class="field">
        <label for="p">Password</label>
        <input class="input" id="p" name="password" type="password" autocomplete="current-password" required>
      </div>
      <p class="form-msg err" role="alert"><?= h($error) ?></p>
      <button class="btn primary block" type="submit">Log in</button>
      <a class="btn block" href="../index.php">Back to booking page</a>
    </div>
  </form>
</main>
</body>
</html>
