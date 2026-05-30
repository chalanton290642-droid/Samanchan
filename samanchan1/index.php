<?php
session_start();

// ==========================================
// 1. การตั้งค่าระบบออนไลน์และการเชื่อมต่อ Google Services
// ==========================================
$is_restricted_to_school = false; // ปิดระบบจำกัดเครือข่าย เพื่อให้ใช้งานผ่านอินเทอร์เน็ตทั่วไปได้ (เปลี่ยนเป็น true หากต้องการเปิดใช้งานเฉพาะในโรงเรียนภายหลัง)
$school_bypass_password = "school1234";

// ลิงก์ Web App ที่ได้จาก Google Apps Script (ใส่ลิงก์ของคุณเมื่อนำไปเชื่อมโยงกับ Google Sheets / Drive)
$google_apps_script_url = "https://script.google.com/macros/s/AKfycbw-IjULQBYKhi5-6q33EonwgMrlLy5q8GNyhNiOHJ0MdaBXEY_InfTNUvLmZjw9ycDn/exec";

// ตรวจหา Domain URL ปัจจุบันแบบอัตโนมัติ เพื่อส่งลิงก์ไฟล์ให้กับ Google
$protocol = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off' || $_SERVER['SERVER_PORT'] == 443) ? "https://" : "http://";
$domain_url = $protocol . $_SERVER['HTTP_HOST'] . dirname($_SERVER['PHP_SELF']) . "/";

// ฟังก์ชันตรวจสอบ IP ของผู้ใช้งาน (ใช้ในกรณีเปิดใช้งานโหมดจำกัดสิทธิ์เฉพาะ Wi-Fi โรงเรียน)
function getUserIP() {
    if (!empty($_SERVER['HTTP_CLIENT_IP'])) {
        return $_SERVER['HTTP_CLIENT_IP'];
    } elseif (!empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
        return $_SERVER['HTTP_X_FORWARDED_FOR'];
    } else {
        return $_SERVER['REMOTE_ADDR'];
    }
}

function isSchoolNetwork($ip) {
    $school_prefixes = ['192.168.', '10.', '172.16.', '127.0.0.1', '::1'];
    foreach ($school_prefixes as $prefix) {
        if (strpos($ip, $prefix) === 0) {
            return true;
        }
    }
    return false;
}

$user_ip = getUserIP();
$has_access = true;

if ($is_restricted_to_school && !isSchoolNetwork($user_ip)) {
    if (!isset($_SESSION['school_bypass']) || $_SESSION['school_bypass'] !== true) {
        $has_access = false;
    }
}

if (isset($_POST['action']) && $_POST['action'] === 'bypass_network') {
    if ($_POST['bypass_password'] === $school_bypass_password) {
        $_SESSION['school_bypass'] = true;
        header("Location: index.php");
        exit;
    } else {
        $error_bypass = "รหัสผ่านไม่ถูกต้อง กรุณาติดต่อฝ่ายไอทีของโรงเรียน";
    }
}

// ==========================================
// 2. จัดการฐานข้อมูลและโฟลเดอร์จัดเก็บไฟล์ในเซิร์ฟเวอร์
// ==========================================
$db_file = __DIR__ . '/school_database.db';
$upload_dir = __DIR__ . '/uploads/';

if (!file_exists($upload_dir)) {
    mkdir($upload_dir, 0777, true);
}

try {
    $db = new PDO("sqlite:" . $db_file);
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    
    // สร้างตารางแผนการสอน
    $db->exec("CREATE TABLE IF NOT EXISTS lesson_plans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        teacher TEXT NOT NULL,
        department TEXT NOT NULL,
        grade TEXT NOT NULL,
        subject TEXT NOT NULL,
        unit TEXT NOT NULL,
        status TEXT DEFAULT 'รอตรวจ',
        comments TEXT DEFAULT '-',
        files_json TEXT NOT NULL,
        director_file_json TEXT DEFAULT NULL,
        google_sheet_status TEXT DEFAULT 'ยังไม่เชื่อมต่อ',
        timestamp TEXT NOT NULL
    )");

    // สร้างตารางการจองนิเทศ
    $db->exec("CREATE TABLE IF NOT EXISTS bookings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        teacher TEXT NOT NULL,
        day TEXT NOT NULL,
        period TEXT NOT NULL,
        subject TEXT NOT NULL
    )");

} catch (PDOException $e) {
    die("ไม่สามารถเชื่อมต่อฐานข้อมูลได้: " . $e->getMessage());
}

// ==========================================
// 3. API สำหรับควบคุมและการส่งผ่านอินเทอร์เน็ต
// ==========================================
if (isset($_GET['api'])) {
    header('Content-Type: application/json');
    
    if ($_GET['api'] === 'get_plans') {
        $stmt = $db->query("SELECT * FROM lesson_plans ORDER BY id DESC");
        $plans = $stmt->fetchAll(PDO::FETCH_ASSOC);
        echo json_encode($plans);
        exit;
    }

    if ($_GET['api'] === 'get_bookings') {
        $stmt = $db->query("SELECT * FROM bookings");
        $bookings = $stmt->fetchAll(PDO::FETCH_ASSOC);
        echo json_encode($bookings);
        exit;
    }

    if ($_GET['api'] === 'submit_plan' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $teacher = $_POST['teacher'] ?? '';
        $department = $_POST['department'] ?? '';
        $grade = $_POST['grade'] ?? '';
        $subject = $_POST['subject'] ?? '';
        $unit = $_POST['unit'] ?? '';
        
        $uploaded_files = [];
        $google_sheet_status = "ไม่ได้ระบุ URL คลาวด์";
        
        if (!empty($_FILES['files']['name'][0])) {
            foreach ($_FILES['files']['name'] as $key => $name) {
                $tmp_name = $_FILES['files']['tmp_name'][$key];
                $file_size = number_format($_FILES['files']['size'][$key] / (1024 * 1024), 2) . ' MB';
                $ext = pathinfo($name, PATHINFO_EXTENSION);
                $new_filename = 'PLAN_' . time() . '_' . $key . '.' . $ext;
                $public_file_url = $domain_url . 'uploads/' . $new_filename;
                
                if (move_uploaded_file($tmp_name, $upload_dir . $new_filename)) {
                    $uploaded_files[] = [
                        'name' => $name,
                        'size' => $file_size,
                        'path' => 'uploads/' . $new_filename,
                        'public_url' => $public_file_url
                    ];

                    // แปลงไฟล์เป็น Base64 สำหรับส่งไป Apps Script
                    $file_data_base64 = 'data:application/octet-stream;base64,' . base64_encode(file_get_contents($upload_dir . $new_filename));

                    // บันทึกและส่งผ่าน API Google Apps Script ข้ามอินเทอร์เน็ตแบบทันที
                    if (!empty($google_apps_script_url)) {
                        $post_data = [
                            'action' => 'submit_plan',
                            'teacher' => $teacher,
                            'department' => $department,
                            'grade' => $grade,
                            'subject' => $subject,
                            'unit' => $unit,
                            'fileName' => $name,
                            'fileData' => $file_data_base64
                        ];

                        $ch = curl_init($google_apps_script_url);
                        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
                        curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
                        curl_setopt($ch, CURLOPT_POST, true);
                        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($post_data));
                        curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json', 'Accept: application/json']);
                        $api_response = curl_exec($ch);
                        $curl_error = curl_error($ch);
                        $http_code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
                        $curl_total_time = curl_getinfo($ch, CURLINFO_TOTAL_TIME);
                        $curl_primary_ip = curl_getinfo($ch, CURLINFO_PRIMARY_IP);
                        $curl_primary_port = curl_getinfo($ch, CURLINFO_PRIMARY_PORT);
                        $curl_content_type = curl_getinfo($ch, CURLINFO_CONTENT_TYPE);
                        curl_close($ch);

                        $api_response = trim((string)$api_response);
                        $raw_response = $api_response;

                        $debug_details = "[Debug: endpoint={$google_apps_script_url}, HTTP={$http_code}, curl_error=" . ($curl_error ?: 'none') . ", total_time=" . round((float)$curl_total_time, 4) . "s, primary_ip={$curl_primary_ip}:{$curl_primary_port}, content_type=" . ($curl_content_type ?: 'unknown') . ", raw_response=" . ($raw_response !== '' ? addslashes($raw_response) : 'empty') . "]";

                        if ($curl_error) {
                            $google_sheet_status = "เชื่อมโยงล้มเหลว: ไม่สามารถติดต่อ Google Apps Script ได้ ({$curl_error}) {$debug_details}";
                        } elseif ($http_code >= 400) {
                            $google_sheet_status = "เชื่อมโยงล้มเหลว: Google Apps Script ตอบกลับสถานะ HTTP {$http_code} ({$raw_response}) {$debug_details}";
                        } elseif (preg_match('/DriveApp|ไม่ได้รับอนุญาต|permission|not authorized|You do not have permission to access DriveApp/i', $raw_response)) {
                            $google_sheet_status = "Google Drive ถูกปฏิเสธสิทธิ์: ไม่ได้รับอนุญาตให้เข้าถึง DriveApp กรุณาอนุญาตสิทธิ์ Drive ใน Apps Script หรือใช้โหมดจำลองหลังจากตั้งค่าเสร็จ {$debug_details}";
                        } elseif (preg_match('/Exception:|Error:|ERROR/i', $raw_response)) {
                            $google_sheet_status = "เชื่อมโยงล้มเหลวใน Google Apps Script: {$raw_response} {$debug_details}";
                        } else {
                            $res_json = json_decode($raw_response, true);

                            if (!is_array($res_json)) {
                                $google_sheet_status = "เชื่อมโยงล้มเหลว: Google Apps Script ส่งผลลัพธ์ที่ไม่ใช่ JSON ตรวจสอบ URL หรือสิทธิ์การใช้งาน. ข้อความดิบ: {$raw_response} {$debug_details}";
                            } elseif (isset($res_json['status']) && $res_json['status'] === 'success') {
                                $google_sheet_status = "ซิงค์ Google Cloud สำเร็จ";
                                // นำลิงก์จริงของ Google Drive มาบันทึกทับใน Array
                                if (!empty($res_json['fileUrls']) && is_array($res_json['fileUrls'])) {
                                    $uploaded_files[$key]['google_drive_url'] = $res_json['fileUrls'][0];
                                } elseif (!empty($res_json['fileUrl'])) {
                                    $uploaded_files[$key]['google_drive_url'] = $res_json['fileUrl'];
                                }
                            } else {
                                $raw_message = $res_json['message'] ?? 'ไร้การตอบกลับ';
                                $drive_permission_error = preg_match('/DriveApp|ไม่ได้รับอนุญาต|permission|not authorized/i', $raw_message);

                                if ($drive_permission_error) {
                                    $google_sheet_status = "Google Drive ถูกปฏิเสธสิทธิ์: ไม่ได้รับอนุญาตให้เข้าถึง DriveApp กรุณาอนุญาตสิทธิ์ Drive ใน Apps Script หรือใช้โหมดจำลองหลังจากตั้งค่าเสร็จ {$debug_details}";
                                } else {
                                    $google_sheet_status = "เชื่อมโยงล้มเหลว: {$raw_message} {$debug_details}";
                                }
                            }
                        }
                    } else {
                        $google_sheet_status = "สำเร็จ (จำลองคลาวด์ออฟไลน์)";
                    }
                }
            }
        }
        
        $files_json = json_encode($uploaded_files);
        $timestamp = date('d/m/Y H:i') . ' น.';
        
        $stmt = $db->prepare("INSERT INTO lesson_plans (teacher, department, grade, subject, unit, files_json, google_sheet_status, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
        $stmt->execute([$teacher, $department, $grade, $subject, $unit, $files_json, $google_sheet_status, $timestamp]);
        
        $drive_sync_warning = stripos($google_sheet_status, 'Google Drive ถูกปฏิเสธสิทธิ์') !== false || stripos($google_sheet_status, 'เชื่อมโยงล้มเหลว') !== false;
        echo json_encode([
            'status' => 'success',
            'cloud_status' => $google_sheet_status,
            'cloud_sync_warning' => $drive_sync_warning
        ]);
        exit;
    }

    if ($_GET['api'] === 'delete_plan' && isset($_GET['id'])) {
        $stmt = $db->prepare("DELETE FROM lesson_plans WHERE id = ?");
        $stmt->execute([$_GET['id']]);
        echo json_encode(['status' => 'success']);
        exit;
    }

    if ($_GET['api'] === 'save_feedback' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $id = $_POST['id'] ?? '';
        $status = $_POST['status'] ?? 'ตรวจแล้ว';
        $comments = $_POST['comments'] ?? '';
        $director_file_json = null;

        if (!empty($_FILES['director_file']['name'])) {
            $name = $_FILES['director_file']['name'];
            $tmp_name = $_FILES['director_file']['tmp_name'];
            $file_size = number_format($_FILES['director_file']['size'] / (1024 * 1024), 2) . ' MB';
            $ext = pathinfo($name, PATHINFO_EXTENSION);
            $new_filename = 'DIR_SIGNED_' . time() . '.' . $ext;
            
            if (move_uploaded_file($tmp_name, $upload_dir . $new_filename)) {
                $director_file_json = json_encode([
                    'name' => $name,
                    'size' => $file_size,
                    'path' => 'uploads/' . $new_filename,
                    'public_url' => $domain_url . 'uploads/' . $new_filename
                ]);
            }
        }

        if ($director_file_json) {
            $stmt = $db->prepare("UPDATE lesson_plans SET status = ?, comments = ?, director_file_json = ? WHERE id = ?");
            $stmt->execute([$status, $comments, $director_file_json, $id]);
        } else {
            $stmt = $db->prepare("UPDATE lesson_plans SET status = ?, comments = ? WHERE id = ?");
            $stmt->execute([$status, $comments, $id]);
        }

        echo json_encode(['status' => 'success']);
        exit;
    }

    if ($_GET['api'] === 'add_booking' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $teacher = $_POST['teacher'] ?? '';
        $day = $_POST['day'] ?? '';
        $period = $_POST['period'] ?? '';
        $subject = $_POST['subject'] ?? '';

        $check = $db->prepare("SELECT COUNT(*) FROM bookings WHERE day = ? AND period = ?");
        $check->execute([$day, $period]);
        if ($check->fetchColumn() > 0) {
            echo json_encode(['status' => 'error', 'message' => 'คาบเรียนนี้ถูกจองไปแล้วโดยครูท่านอื่น']);
            exit;
        }

        $stmt = $db->prepare("INSERT INTO bookings (teacher, day, period, subject) VALUES (?, ?, ?, ?)");
        $stmt->execute([$teacher, $day, $period, $subject]);
        echo json_encode(['status' => 'success']);
        exit;
    }

    if ($_GET['api'] === 'cancel_booking' && isset($_GET['id'])) {
        $stmt = $db->prepare("DELETE FROM bookings WHERE id = ?");
        $stmt->execute([$_GET['id']]);
        echo json_encode(['status' => 'success']);
        exit;
    }
}

if (!$has_access):
?>
<!DOCTYPE html>
<html lang="th">
<head>
    <meta charset="UTF-8">
    <title>ระบบจำกัดเครือข่ายความปลอดภัยโรงเรียน</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap" rel="stylesheet">
    <style>body { font-family: 'Sarabun', sans-serif; }</style>
</head>
<body class="bg-slate-900 min-h-screen flex items-center justify-center p-4">
    <div class="max-w-md w-full bg-white rounded-3xl shadow-2xl p-8 border border-slate-100 text-center">
        <div class="bg-amber-50 text-amber-600 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="w-10 h-10">
              <path stroke-linecap="round" stroke-linejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
            </svg>
        </div>
        <h2 class="text-2xl font-bold text-slate-800 mb-2">เข้าใช้งานได้จากในเครือข่ายโรงเรียน</h2>
        <p class="text-slate-500 text-sm mb-6 leading-relaxed">
            ระบบวิชาการนี้ได้รับการจำกัดความปลอดภัยให้ออนไลน์เฉพาะระบบ Wi-Fi / Intranet ของโรงเรียนเท่านั้น <br>
            <span class="text-xs font-semibold text-slate-400">(ไอพีของคุณคือ: <?php echo htmlspecialchars($user_ip); ?>)</span>
        </p>

        <form method="POST" class="space-y-4">
            <input type="hidden" name="action" value="bypass_network">
            <div>
                <label class="block text-left text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">เข้าใช้งานภายนอก (Bypass) ป้อนรหัสเพื่อทำงานออนไลน์ที่บ้าน</label>
                <input type="password" name="bypass_password" required placeholder="ระบุรหัสผ่านปลดล็อกระบบ" 
                    class="w-full rounded-2xl border border-slate-200 p-3 text-center text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
            </div>
            
            <?php if (isset($error_bypass)): ?>
                <p class="text-xs text-rose-600 font-semibold"><?php echo $error_bypass; ?></p>
            <?php endif; ?>

            <button type="submit" class="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 px-6 rounded-2xl shadow-lg transition-all text-sm">
                ปลดล็อกระบบเพื่อใช้งานภายนอก
            </button>
        </form>
    </div>
</body>
</html>
<?php 
exit;
endif; 

?>
<!DOCTYPE html>
<html lang="th">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>ระบบส่งแผนการสอนและจองนิเทศการสอนออนไลน์</title>
    <!-- Tailwind CSS CDN -->
    <script src="https://cdn.tailwindcss.com"></script>
    <!-- Lucide Icons CDN -->
    <script src="https://unpkg.com/lucide@latest"></script>
    <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@300;400;500;600;700&display=swap" rel="stylesheet">
    <style>
        body { font-family: 'Sarabun', sans-serif; }
    </style>
</head>
<body class="bg-slate-50 min-h-screen text-slate-800">

    <!-- Top Navigation Bar -->
    <header class="bg-indigo-900 text-white shadow-lg sticky top-0 z-50">
        <div class="max-w-7xl mx-auto px-4 py-3 flex flex-wrap justify-between items-center gap-4">
            <div class="flex items-center space-x-3">
                <div class="bg-white p-2 rounded-lg text-indigo-900 shadow-md">
                    <i data-lucide="graduation-cap" class="w-8 h-8"></i>
                </div>
                <div>
                    <h1 class="text-lg font-bold leading-tight">ระบบวิชาการและนิเทศการสอนออนไลน์</h1>
                    <p class="text-xs text-indigo-200">โรงเรียนพัฒนาการเรียนรู้และเทคโนโลยี (ใช้งานครอบคลุมผ่านอินเทอร์เน็ต)</p>
                </div>
            </div>
            
            <!-- Quick Role Switcher with Director Guard -->
            <div class="flex items-center bg-indigo-950/60 p-1.5 rounded-full border border-indigo-700/50">
                <button id="btn-role-teacher" onclick="switchRole('teacher')" class="px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all duration-300 bg-indigo-600 text-white shadow-sm">
                    <i data-lucide="user" class="w-3.5 h-3.5"></i>
                    บทบาทคุณครู
                </button>
                <button id="btn-role-director" onclick="switchRole('director')" class="px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all duration-300 text-indigo-300 hover:text-white">
                    <i data-lucide="lock" class="w-3.5 h-3.5" id="role-director-lock-icon"></i>
                    บทบาทผู้อำนวยการ
                </button>
                <button id="btn-director-logout" onclick="logoutDirector()" class="hidden ml-2 px-3 py-1.5 rounded-full text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white flex items-center gap-1 transition-all">
                    <i data-lucide="log-out" class="w-3 h-3"></i>
                    ออกระบบ ผอ.
                </button>
            </div>
        </div>
    </header>

    <!-- Main Wrapper -->
    <main class="max-w-7xl mx-auto px-4 py-6">
        
        <!-- Status Notification Banner -->
        <div id="role-banner" class="bg-indigo-50 border-l-4 border-indigo-500 p-4 rounded-r-xl mb-6 flex items-center justify-between shadow-sm">
            <div class="flex items-center space-x-3">
                <div class="bg-indigo-100 p-2 rounded-full text-indigo-600" id="role-icon-container">
                    <i data-lucide="globe" class="w-5 h-5 animate-spin"></i>
                </div>
                <div>
                    <p class="text-xs text-slate-500 font-medium uppercase tracking-wider">สถานะการทำงาน</p>
                    <p class="font-bold text-slate-800" id="role-text">คุณกำลังเข้าใช้งานในฐานะ: คุณครูผู้สอน (ระบบส่งแผนการสอนออนไลน์ เชื่อมคลาวด์)</p>
                </div>
            </div>
            <span class="text-xs bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full font-bold flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                ออนไลน์แบบเรียลไทม์
            </span>
        </div>

        <!-- Sidebar + Main Content Layout -->
        <div class="grid grid-cols-1 lg:grid-cols-4 gap-6">
            
            <!-- Side Navigation Menu -->
            <aside class="lg:col-span-1 space-y-4">
                <div class="bg-white p-4 rounded-2xl shadow-sm border border-slate-100">
                    <p class="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3 px-2">เมนูการทำงาน</p>
                    <nav class="space-y-1">
                        <button onclick="switchTab('dashboard')" id="nav-dashboard" class="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors bg-indigo-50 text-indigo-600">
                            <span class="flex items-center gap-3">
                                <i data-lucide="layout-dashboard" class="w-4 h-4"></i>
                                แผงควบคุม (Dashboard)
                            </span>
                            <span class="text-xs bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded-full" id="badge-total-plans">0</span>
                        </button>
                        
                        <button onclick="switchTab('submit-plan')" id="nav-submit-plan" class="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors text-slate-600 hover:bg-slate-50 hover:text-indigo-600">
                            <i data-lucide="file-text" class="w-4 h-4"></i>
                            ส่งแผนการสอนออนไลน์
                        </button>
                        
                        <button onclick="switchTab('booking')" id="nav-booking" class="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors text-slate-600 hover:bg-slate-50 hover:text-indigo-600">
                            <i data-lucide="calendar" class="w-4 h-4"></i>
                            จองการนิเทศออนไลน์
                        </button>
                        
                        <button onclick="switchTab('database-sync')" id="nav-database-sync" class="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors text-emerald-600 hover:bg-emerald-50">
                            <i data-lucide="cloud-lightning" class="w-4 h-4"></i>
                            ระบบฐานข้อมูลคลาวด์
                        </button>
                    </nav>
                </div>

                <!-- Live Statistics Widget -->
                <div class="bg-gradient-to-br from-indigo-800 to-indigo-950 text-white p-5 rounded-2xl shadow-md space-y-4">
                    <div>
                        <h4 class="font-bold text-sm">สถิติระบบนิเทศสัปดาห์นี้</h4>
                        <p class="text-xs text-indigo-200">ประมวลผลออนไลน์ (Cloud DB)</p>
                    </div>
                    <div class="grid grid-cols-2 gap-3 pt-2">
                        <div class="bg-indigo-900/50 p-3 rounded-xl border border-indigo-700/30">
                            <p class="text-2xl font-bold" id="stat-approved">0</p>
                            <p class="text-[10px] text-indigo-300 font-medium">ตรวจผ่านแล้ว</p>
                        </div>
                        <div class="bg-indigo-900/50 p-3 rounded-xl border border-indigo-700/30">
                            <p class="text-2xl font-bold" id="stat-booked">0</p>
                            <p class="text-[10px] text-indigo-300 font-medium">คิวนัดนิเทศ</p>
                        </div>
                    </div>
                </div>
            </aside>

            <!-- Main Content Section -->
            <section class="lg:col-span-3 space-y-6">

                <!-- TAB 1: DASHBOARD -->
                <div id="tab-dashboard" class="space-y-6">
                    <div class="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                        <h2 class="text-xl font-bold text-slate-800 mb-2 flex items-center gap-2">
                            <i data-lucide="layout-dashboard" class="text-indigo-600"></i>
                            แผงติดตามผลส่งแผนและการจองนิเทศผ่านเครือข่ายอินเทอร์เน็ต
                        </h2>
                        <p class="text-slate-500 text-sm">ระบบเชื่อมโยงไฟล์จากเซิร์ฟเวอร์แบบออนไลน์ สามารถตรวจสอบสถานะงาน ผลการตรวจจาก ผอ. และตารางนิเทศได้แบบเรียลไทม์</p>
                    </div>

                    <!-- Filter & Lists -->
                    <div class="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                        <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 border-b border-slate-100 pb-4">
                            <div>
                                <h3 class="font-bold text-lg text-slate-800">รายการส่งแผนการสอนวิชาการออนไลน์ทั้งหมด</h3>
                                <p class="text-xs text-slate-400">อัปเดตจากฐานข้อมูลเซิร์ฟเวอร์โรงเรียนโดยตรง</p>
                            </div>
                            <div class="flex gap-2">
                                <span class="bg-amber-100 text-amber-800 text-xs px-3 py-1.5 rounded-full font-semibold flex items-center gap-1">
                                    <span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                                    มีแผนรอตรวจ <span class="ml-1" id="badge-pending-plans">0</span>
                                </span>
                            </div>
                        </div>

                        <!-- Plans List Table -->
                        <div class="overflow-x-auto">
                            <table class="w-full text-left border-collapse">
                                <thead>
                                    <tr class="text-xs font-semibold text-slate-400 uppercase tracking-wider bg-slate-50 border-b border-slate-100">
                                        <th class="py-3 px-4">ผู้ส่ง / วิชา</th>
                                        <th class="py-3 px-4">กลุ่มสาระ / ชั้น</th>
                                        <th class="py-3 px-4">ชื่อแผน / ไฟล์แนบ (คลิกเปิดแท็บใหม่)</th>
                                        <th class="py-3 px-4">สถานะการตรวจ</th>
                                        <th class="py-3 px-4 text-center">คำแนะนำ / ไฟล์ส่งกลับ</th>
                                        <th class="py-3 px-4 text-right">การจัดการ</th>
                                    </tr>
                                </thead>
                                <tbody id="dashboard-plans-table-body" class="divide-y divide-slate-100 text-sm">
                                    <!-- Populated programmatically -->
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <!-- Booked Schedules Container -->
                    <div class="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                        <div class="border-b border-slate-100 pb-4 mb-4">
                            <h3 class="font-bold text-lg text-slate-800 flex items-center gap-2">
                                <i data-lucide="calendar-check" class="text-emerald-500"></i>
                                ตารางการนิเทศการสอนที่นัดหมายแล้วสัปดาห์นี้
                            </h3>
                            <p class="text-xs text-slate-400">สถานะคิวนิเทศออนไลน์ของคุณครูแต่ละท่าน</p>
                        </div>
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-4" id="booked-list-container">
                            <!-- Populated programmatically -->
                        </div>
                    </div>
                </div>

                <!-- TAB 2: SUBMIT PLAN FORM -->
                <div id="tab-submit-plan" class="hidden space-y-6">
                    <div class="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                        <div class="border-b border-slate-100 pb-4 mb-6">
                            <h2 class="text-xl font-bold text-slate-800 flex items-center gap-2">
                                <i data-lucide="cloud-upload" class="text-indigo-600"></i>
                                แบบฟอร์มออนไลน์ส่งแผนการสอนรายสัปดาห์ (ส่งงานอินเทอร์เน็ต)
                            </h2>
                            <p class="text-sm text-slate-500">ไฟล์และข้อมูลจะจัดเก็บในฐานข้อมูลกลาง และสามารถตั้งค่าส่งสตรีมข้ามระบบไปยัง Google Drive ของโรงเรียนแบบอัจฉริยะ</p>
                        </div>

                        <!-- Form -->
                        <form id="plan-submission-form" onsubmit="handleFormSubmission(event)" class="space-y-6" enctype="multipart/form-data">
                            <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                                
                                <!-- Name Input -->
                                <div>
                                    <label class="block text-sm font-semibold text-slate-700 mb-2">ชื่อ - นามสกุล ผู้สอน <span class="text-red-500">*</span></label>
                                    <div class="relative">
                                        <span class="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                                            <i data-lucide="user" class="w-4 h-4"></i>
                                        </span>
                                        <input type="text" id="teacher-name" required placeholder="เช่น ครูสมชาย ตั้งใจสอน" 
                                            class="pl-10 w-full rounded-xl border border-slate-200 p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                                    </div>
                                </div>

                                <!-- Department Group Dropdown -->
                                <div>
                                    <label class="block text-sm font-semibold text-slate-700 mb-2">กลุ่มสาระการเรียนรู้ <span class="text-red-500">*</span></label>
                                    <select id="department-group" required class="w-full rounded-xl border border-slate-200 p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white">
                                        <option value="" disabled selected>-- เลือกกลุ่มสาระการเรียนรู้ --</option>
                                        <option value="วิทยาศาสตร์และเทคโนโลยี">วิทยาศาสตร์และเทคโนโลยี</option>
                                        <option value="คณิตศาสตร์">คณิตศาสตร์</option>
                                        <option value="ภาษาไทย">ภาษาไทย</option>
                                        <option value="ภาษาต่างประเทศ">ภาษาต่างประเทศ</option>
                                        <option value="สังคมศึกษา ศาสนา และวัฒนธรรม">สังคมศึกษา ศาสนา และวัฒนธรรม</option>
                                        <option value="ศิลปะ">ศิลปะ</option>
                                        <option value="การงานอาชีพ">การงานอาชีพ</option>
                                        <option value="สุขศึกษาและพลศึกษา">สุขศึกษาและพลศึกษา</option>
                                        <option value="การศึกษาปฐมวัย">การศึกษาปฐมวัย</option>
                                    </select>
                                </div>

                                <!-- Grade Level -->
                                <div>
                                    <label class="block text-sm font-semibold text-slate-700 mb-2">ระดับชั้น <span class="text-red-500">*</span></label>
                                    <select id="grade-level" required class="w-full rounded-xl border border-slate-200 p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white">
                                        <option value="" disabled selected>-- เลือกระดับชั้นเรียน --</option>
                                        <option value="ปฐมวัย (อนุบาล 1-3)">ปฐมวัย (อนุบาล 1-3)</option>
                                        <option value="ประถมศึกษาปีที่ 1-6">ประถมศึกษาปีที่ 1-6</option>
                                        <option value="มัธยมศึกษาตอนต้น (ม.1-3)">มัธยมศึกษาตอนต้น (ม.1-3)</option>
                                        <option value="มัธยมศึกษาตอนปลาย (ม.4-6)">มัธยมศึกษาตอนปลาย (ม.4-6)</option>
                                    </select>
                                </div>

                                <!-- Subject Name -->
                                <div>
                                    <label class="block text-sm font-semibold text-slate-700 mb-2">รายวิชา <span class="text-red-500">*</span></label>
                                    <div class="relative">
                                        <span class="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                                            <i data-lucide="book-open" class="w-4 h-4"></i>
                                        </span>
                                        <input type="text" id="subject-name" required placeholder="เช่น เทคโนโลยีปัญญาประดิษฐ์ในชีวิตประจำวัน" 
                                            class="pl-10 w-full rounded-xl border border-slate-200 p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                                    </div>
                                </div>

                                <!-- Learning Unit -->
                                <div class="md:col-span-2">
                                    <label class="block text-sm font-semibold text-slate-700 mb-2">หน่วยการเรียนรู้ที่และหัวข้อหน่วยการเรียนรู้ <span class="text-red-500">*</span></label>
                                    <input type="text" id="learning-unit" required placeholder="เช่น หน่วยที่ 3: ระบบเทคโนโลยีและการพัฒนาซอฟต์แวร์" 
                                        class="w-full rounded-xl border border-slate-200 p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                                </div>

                                <!-- File Attachment -->
                                <div class="md:col-span-2">
                                    <label class="block text-sm font-semibold text-slate-700 mb-2">แนบไฟล์แผนการสอนเพื่อส่งออนไลน์ (อย่างน้อย 1 ไฟล์ขึ้นไป) <span class="text-red-500">*</span></label>
                                    <div class="border-2 border-dashed border-indigo-200 hover:border-indigo-400 transition-colors rounded-2xl bg-indigo-50/20 p-6 text-center cursor-pointer relative" id="dropzone">
                                        <input type="file" id="lesson-plan-files" name="files[]" multiple required class="absolute inset-0 w-full h-full opacity-0 cursor-pointer">
                                        <div class="space-y-2 pointer-events-none">
                                            <i data-lucide="upload-cloud" class="w-10 h-10 mx-auto text-indigo-500"></i>
                                            <p class="text-slate-600 font-medium text-sm">คลิกเพื่ออัปโหลด หรือลากไฟล์มาวางที่นี่เพื่อประมวลผลออนไลน์</p>
                                            <p class="text-xs text-slate-400">รองรับไฟล์แผนการสอนรูปแบบ PDF, DOCX, JPEG, PNG, ZIP</p>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div class="flex justify-end pt-4 border-t border-slate-100">
                                <button type="submit" class="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm px-6 py-3 rounded-xl shadow-md transition-all flex items-center gap-2">
                                    <i data-lucide="send" class="w-4 h-4"></i>
                                    บันทึกแผนและอัปโหลดขึ้นคลาวด์ออนไลน์
                                </button>
                            </div>
                        </form>
                    </div>
                </div>

                <!-- TAB 3: BOOKING ONLINE SYSTEM -->
                <div id="tab-booking" class="hidden space-y-6">
                    <div class="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                        <div class="border-b border-slate-100 pb-4 mb-4">
                            <h2 class="text-xl font-bold text-slate-800 flex items-center gap-2">
                                <i data-lucide="calendar" class="text-indigo-600"></i>
                                ระบบจองการนิเทศการสอนออนไลน์ (นัดหมาย ผอ. ผ่านอินเทอร์เน็ต)
                            </h2>
                            <p class="text-sm text-slate-500">กรุณาเลือกวันและคาบเรียนที่คุณต้องการจองบนตารางเรียนเพื่อแจ้งผู้อำนวยการผ่านระบบคลาวด์</p>
                        </div>

                        <!-- Grid Info -->
                        <div class="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-500 bg-slate-50 p-3 rounded-xl mb-6">
                            <span class="flex items-center gap-1.5"><span class="w-3 h-3 rounded bg-white border border-slate-200"></span> ว่างพร้อมจอง</span>
                            <span class="flex items-center gap-1.5"><span class="w-3 h-3 rounded bg-indigo-500"></span> คาบที่ท่านคลิกเลือก</span>
                            <span class="flex items-center gap-1.5"><span class="w-3 h-3 rounded bg-slate-200"></span> มีผู้จองไปแล้ว</span>
                        </div>

                        <!-- Schedule Grid Table -->
                        <div class="overflow-x-auto">
                            <table class="w-full text-center border-collapse min-w-[700px]">
                                <thead>
                                    <tr class="bg-slate-100 text-slate-700 text-xs font-bold border-b border-slate-200">
                                        <th class="py-3 px-2 border border-slate-200">วัน / คาบ</th>
                                        <th class="py-3 px-2 border border-slate-200">คาบ 1<br><span class="font-normal text-[10px]">09.00-10.00</span></th>
                                        <th class="py-3 px-2 border border-slate-200">คาบ 2<br><span class="font-normal text-[10px]">10.00-11.00</span></th>
                                        <th class="py-3 px-2 border border-slate-200">คาบ 3<br><span class="font-normal text-[10px]">11.00-12.00</span></th>
                                        <th class="py-3 px-2 border border-slate-200 bg-slate-200 text-slate-500">พักกลางวัน<br><span class="font-normal text-[10px]">12.00-13.00</span></th>
                                        <th class="py-3 px-2 border border-slate-200">คาบ 4<br><span class="font-normal text-[10px]">13.00-14.00</span></th>
                                        <th class="py-3 px-2 border border-slate-200">คาบ 5<br><span class="font-normal text-[10px]">14.00-15.00</span></th>
                                    </tr>
                                </thead>
                                <tbody id="interactive-timetable-body" class="text-xs">
                                    <!-- Dynamic -->
                                </tbody>
                            </table>
                        </div>

                        <!-- Form selection details -->
                        <div class="mt-8 bg-slate-50 p-6 rounded-2xl border border-slate-100">
                            <h3 class="font-bold text-slate-800 mb-4 flex items-center gap-1.5 text-base">
                                <i data-lucide="check-circle" class="text-indigo-600 w-5 h-5"></i>
                                รายละเอียดนัดหมายการนิเทศที่เลือกผ่านระบบออนไลน์
                            </h3>

                            <form id="booking-confirmation-form" onsubmit="handleBookingSubmission(event)" class="grid grid-cols-1 md:grid-cols-4 gap-6">
                                <div>
                                    <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">ชื่อ - นามสกุล ครูผู้ขอรับการนิเทศ <span class="text-red-500">*</span></label>
                                    <input type="text" id="booking-teacher-name" required placeholder="ระบุชื่อ-นามสกุล ของท่าน" 
                                        class="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-semibold text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                                </div>
                                <div>
                                    <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">วันเรียนนิเทศการสอน</label>
                                    <input type="text" id="display-day" readonly placeholder="กรุณาคลิกเลือกคาบบนตารางสอน" 
                                        class="w-full bg-slate-100 border border-slate-200 rounded-xl p-3 text-sm font-semibold text-slate-500 shadow-sm focus:outline-none">
                                </div>
                                <div>
                                    <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">คาบเรียนและช่วงเวลา</label>
                                    <input type="text" id="display-period" readonly placeholder="กรุณาคลิกเลือกคาบบนตารางสอน" 
                                        class="w-full bg-slate-100 border border-slate-200 rounded-xl p-3 text-sm font-semibold text-slate-500 shadow-sm focus:outline-none">
                                </div>
                                <div class="flex items-end">
                                    <button type="submit" id="btn-submit-booking" disabled class="w-full bg-slate-300 text-slate-500 cursor-not-allowed font-bold text-sm px-6 py-3.5 rounded-xl transition-all shadow-sm flex items-center justify-center gap-2">
                                        <i data-lucide="calendar-plus" class="w-4 h-4"></i>
                                        ยืนยันจองคิวนิเทศบนคลาวด์
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>

                <!-- TAB 4: DATABASE SIMULATION -->
                <div id="tab-database-sync" class="hidden space-y-6">
                    <div class="bg-gradient-to-br from-indigo-800 to-teal-900 text-white p-6 rounded-2xl shadow-md">
                        <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                            <div>
                                <h2 class="text-xl font-bold flex items-center gap-2">
                                    <i data-lucide="cloud"></i>
                                    แผงควบคุมการเชื่อมโยง Google Cloud (Google Sheets & Drive)
                                </h2>
                                <p class="text-sm text-emerald-100">สตรีมข้อมูลผลงานและตารางการนิเทศข้ามระบบไปยังคลาวด์จัดเก็บของคุณโดยตรง</p>
                            </div>
                        </div>
                    </div>

                    <div class="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                        <h3 class="font-bold text-lg text-slate-800 mb-2 flex items-center gap-2">
                            <i data-lucide="settings-2" class="text-indigo-600"></i>
                            วิธีการเชื่อมต่อ Google Sheets & Google Drive ผ่านอินเทอร์เน็ตจริง
                        </h3>
                        <p class="text-sm text-slate-500 mb-4 leading-relaxed">
                            ระบบนี้สร้างขึ้นมาให้สามารถซิงค์ไฟล์จริงเข้า **Google Drive** และข้อมูลแผนจัดเก็บลง **Google Sheets** ของคุณได้ทันทีโดยใช้อินเทอร์เน็ตเป็นตัวกลางผ่าน **Google Apps Script** </p>
                        <div class="bg-slate-900 text-slate-300 p-5 rounded-xl text-xs font-mono space-y-3">
                            <p class="text-emerald-400 font-bold">// ขั้นตอนที่ 1: สร้าง Google Apps Script ใน Google Drive ของคุณ</p>
                            <p>1. เปิด Google Drive -> กด "ใหม่" -> เลือก "Google Apps Script"</p>
                            <p>2. คัดลอกโค้ดสคริปต์ด้านล่างนี้ไปวางในโปรเจกต์สคริปต์ของคุณ:</p>
                            <textarea readonly class="w-full bg-slate-800 text-emerald-300 p-3 rounded border border-slate-700 h-32 text-xs focus:outline-none font-mono">
function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    
    // 1. บันทึกลง Google Sheet ประวัติแผนการสอน
    sheet.appendRow([
      new Date(),
      data.teacher,
      data.department,
      data.grade,
      data.subject,
      data.unit,
      data.file_url
    ]);
    
    return ContentService.createTextOutput(JSON.stringify({"status": "success"}))
      .setMimeType(ContentService.MimeType.JSON);
  } catch(err) {
    return ContentService.createTextOutput(JSON.stringify({"status": "error", "message": err.toString()}))
      .setMimeType(ContentService.MimeType.JSON);
  }
}</textarea>
                            <p>3. กดปุ่ม "ทำให้ใช้งานได้" (Deploy) -> เลือก "แอปพลิเคชันเว็บ" (Web App)</p>
                            <p>4. เลือกผู้มีสิทธิ์เข้าใช้งานเป็น **"ทุกคน" (Anyone)** จากนั้นคัดลอกลิงก์ที่ได้มาวางในตัวแปร <code class="bg-slate-800 text-amber-300 px-1 rounded">$google_apps_script_url</code> ด้านบนสุดในไฟล์ PHP นี้เพื่อเริ่มเชื่อมต่อจริงทันที!</p>
                        </div>
                    </div>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div class="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                            <h3 class="font-bold text-lg text-slate-800 mb-3 flex items-center gap-2">
                                <i data-lucide="file-spreadsheet" class="text-emerald-500"></i>
                                ข้อมูลดิบในระบบ (SQL Local Sync)
                            </h3>
                            <div class="text-xs font-mono bg-slate-900 text-emerald-400 p-4 rounded-xl overflow-x-auto max-h-[300px]">
                                <div id="raw-sql-preview">กำลังดึงข้อมูล...</div>
                            </div>
                        </div>

                        <div class="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                            <h3 class="font-bold text-lg text-slate-800 mb-3 flex items-center gap-2">
                                <i data-lucide="cloud-lightning" class="text-indigo-500"></i>
                                คลังเก็บไฟล์ในเซิร์ฟเวอร์ (Uploads Folder On Server)
                            </h3>
                            <div class="space-y-2 max-h-[300px] overflow-y-auto" id="drive-sim-vault">
                                <!-- Dynamic File Vault List -->
                            </div>
                        </div>
                    </div>
                </div>

            </section>
        </div>
    </main>

    <!-- Interactive File Preview Modal -->
    <div id="preview-modal" class="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 hidden">
        <div class="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden animate-fade-in">
            <div class="bg-slate-900 text-white p-4 flex justify-between items-center">
                <div class="flex items-center gap-2">
                    <i data-lucide="file-text" class="text-indigo-400 w-5 h-5"></i>
                    <span class="font-bold text-sm truncate" id="modal-title">ตัวอย่างไฟล์แผนการสอน</span>
                </div>
                <button onclick="closePreviewModal()" class="text-slate-400 hover:text-white transition-colors">
                    <i data-lucide="x" class="w-5 h-5"></i>
                </button>
            </div>
            <div class="p-6 overflow-y-auto flex-1 bg-slate-50 flex items-center justify-center" id="modal-content">
                <!-- Injected preview code -->
            </div>
            <div class="bg-slate-100 p-4 flex justify-end">
                <button onclick="closePreviewModal()" class="bg-slate-800 text-white px-5 py-2 rounded-xl text-sm font-semibold hover:bg-slate-700 transition-colors">
                    ปิดหน้าต่าง
                </button>
            </div>
        </div>
    </div>

    <!-- Director Login Modal -->
    <div id="director-login-modal" class="fixed inset-0 bg-slate-900/70 z-50 flex items-center justify-center p-4 hidden">
        <div class="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-100">
            <div class="bg-indigo-950 text-white p-6 text-center relative">
                <div class="bg-indigo-600/20 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-3">
                    <i data-lucide="shield-alert" class="w-8 h-8 text-indigo-400"></i>
                </div>
                <h3 class="font-bold text-lg">เข้าสู่ระบบผู้อำนวยการโรงเรียน</h3>
                <p class="text-xs text-indigo-200 mt-1">สิทธิ์วิชาการสำหรับการประเมินและอนุมัติผลแผนการสอน</p>
                <button onclick="closeLoginModal()" class="absolute top-4 right-4 text-indigo-300 hover:text-white">
                    <i data-lucide="x" class="w-5 h-5"></i>
                </button>
            </div>
            <form onsubmit="submitDirectorLogin(event)" class="p-6 space-y-4">
                <div id="login-error-msg" class="hidden bg-rose-50 border border-rose-100 text-rose-700 p-3 rounded-xl text-xs font-semibold flex items-center gap-2">
                    <i data-lucide="alert-circle" class="w-4 h-4 flex-shrink-0"></i>
                    <span>ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง!</span>
                </div>
                
                <div>
                    <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">ชื่อผู้ใช้งาน (Username)</label>
                    <input type="text" id="login-username" required placeholder="ระบุชื่อผู้ใช้งาน" 
                        class="w-full rounded-xl border border-slate-200 p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                </div>

                <div>
                    <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">รหัสผ่าน (Password)</label>
                    <input type="password" id="login-password" required placeholder="ระบุรหัสผ่าน" 
                        class="w-full rounded-xl border border-slate-200 p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                </div>

                <div class="bg-indigo-50 border-l-2 border-indigo-500 p-3 rounded-r-xl text-[11px] text-indigo-950 font-medium">
                    <p class="font-bold text-indigo-900 mb-1">สิทธิ์ทดสอบสำหรับ ผอ.:</p>
                    <p>• ชื่อผู้ใช้งาน: <code class="bg-indigo-100 px-1 rounded font-bold text-slate-900">director</code></p>
                    <p>• รหัสผ่าน: <code class="bg-indigo-100 px-1 rounded font-bold text-slate-900">123456</code></p>
                </div>

                <div class="flex gap-2 pt-2">
                    <button type="button" onclick="closeLoginModal()" class="w-1/2 bg-slate-100 text-slate-600 hover:bg-slate-200 py-2.5 rounded-xl text-xs font-bold">
                        ยกเลิก
                    </button>
                    <button type="submit" class="w-1/2 bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 rounded-xl text-xs font-bold shadow-md">
                        เข้าสู่ระบบ
                    </button>
                </div>
            </form>
        </div>
    </div>

    <!-- Director Feedback Evaluation Modal -->
    <div id="feedback-modal" class="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 hidden">
        <div class="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden">
            <div class="bg-indigo-900 text-white p-4 flex justify-between items-center">
                <h3 class="font-bold text-sm flex items-center gap-2">
                    <i data-lucide="clipboard-signature"></i>
                    ประเมินแผนและส่งไฟล์ลงชื่อกำกับกลับ
                </h3>
                <button onclick="closeFeedbackModal()" class="text-indigo-200 hover:text-white">
                    <i data-lucide="x" class="w-5 h-5"></i>
                </button>
            </div>
            <form onsubmit="saveDirectorFeedback(event)" class="p-6 space-y-4" enctype="multipart/form-data">
                <input type="hidden" id="feedback-plan-id">
                
                <div>
                    <label class="block text-sm font-bold text-slate-700 mb-1.5">ผลการตรวจประเมินแผนการสอน</label>
                    <div class="grid grid-cols-3 gap-2">
                        <label class="border-2 border-slate-100 rounded-xl p-2.5 flex items-center gap-1.5 cursor-pointer hover:bg-emerald-50 bg-white">
                            <input type="radio" name="plan-status" value="ตรวจแล้ว" checked class="accent-emerald-600">
                            <span class="text-xs font-bold text-emerald-800">ตรวจแล้ว</span>
                        </label>
                        <label class="border-2 border-slate-100 rounded-xl p-2.5 flex items-center gap-1.5 cursor-pointer hover:bg-rose-50 bg-white">
                            <input type="radio" name="plan-status" value="แก้ไข" class="accent-rose-600">
                            <span class="text-xs font-bold text-rose-800">แก้ไข</span>
                        </label>
                        <label class="border-2 border-slate-100 rounded-xl p-2.5 flex items-center gap-1.5 cursor-pointer hover:bg-amber-50 bg-white">
                            <input type="radio" name="plan-status" value="รอตรวจ" class="accent-amber-600">
                            <span class="text-xs font-bold text-amber-800">รอตรวจ</span>
                        </label>
                    </div>
                </div>

                <div>
                    <label class="block text-sm font-semibold text-slate-700 mb-1.5">ข้อคิดเห็น / คำเสนอแนะเพิ่มเติม</label>
                    <textarea id="director-comments" required rows="3" placeholder="ระบุคำติชมความสมบูรณ์ของแผนจัดการเรียนรู้นี้..." 
                        class="w-full rounded-xl border border-slate-200 p-3 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"></textarea>
                </div>

                <div>
                    <label class="block text-sm font-semibold text-slate-700 mb-1.5">แนบไฟล์ที่มีการลงชื่อกำกับเรียบร้อยแล้วส่งกลับคืนครูผู้สอน</label>
                    <input type="file" id="director-attach-file" name="director_file" class="w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100">
                </div>

                <div class="flex justify-end gap-2 pt-4 border-t border-slate-100">
                    <button type="button" onclick="closeFeedbackModal()" class="bg-slate-100 text-slate-600 hover:bg-slate-200 px-4 py-2 rounded-xl text-xs font-bold">ยกเลิก</button>
                    <button type="submit" class="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl text-xs font-bold">บันทึกผลการประเมิน</button>
                </div>
            </form>
        </div>
    </div>

    <!-- Screen Toast Message -->
    <div id="toast" class="fixed bottom-5 right-5 z-50 transform translate-y-10 opacity-0 pointer-events-none transition-all duration-300">
        <div class="bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-xl flex items-center gap-3 border border-slate-700">
            <span class="text-emerald-400">
                <i data-lucide="check-circle" class="w-5 h-5"></i>
            </span>
            <span class="text-xs font-semibold" id="toast-message">เรียบร้อย</span>
        </div>
    </div>

    <!-- Scripts for Database Sync and Asynchronous Actions -->
    <script>
        let appState = {
            currentRole: 'teacher',
            isDirectorLoggedIn: false,
            activeTab: 'dashboard',
            plans: [],
            bookings: [],
            selectedDay: '',
            selectedPeriod: ''
        };

        async function fetchAllData() {
            try {
                const responsePlans = await fetch('index.php?api=get_plans');
                appState.plans = await responsePlans.json();

                const responseBookings = await fetch('index.php?api=get_bookings');
                appState.bookings = await responseBookings.json();

                renderAll();
            } catch (err) {
                console.error("ผิดพลาดขณะดึงข้อมูลจากเซิร์ฟเวอร์:", err);
            }
        }

        window.addEventListener('DOMContentLoaded', () => {
            fetchAllData();
            lucide.createIcons();
        });

        function showToast(message) {
            const toast = document.getElementById('toast');
            const msgEl = document.getElementById('toast-message');
            msgEl.textContent = message;
            toast.classList.remove('opacity-0', 'translate-y-10', 'pointer-events-none');
            toast.classList.add('opacity-100', 'translate-y-0');

            setTimeout(() => {
                toast.classList.add('opacity-0', 'translate-y-10', 'pointer-events-none');
                toast.classList.remove('opacity-100', 'translate-y-0');
            }, 3000);
        }

        function switchRole(role) {
            if (role === 'director' && !appState.isDirectorLoggedIn) {
                openLoginModal();
                return;
            }

            appState.currentRole = role;
            
            const btnTeacher = document.getElementById('btn-role-teacher');
            const btnDirector = document.getElementById('btn-role-director');
            const bannerText = document.getElementById('role-text');
            const bannerIcon = document.getElementById('role-icon-container');
            const logoutBtn = document.getElementById('btn-director-logout');
            const lockIcon = document.getElementById('role-director-lock-icon');

            if(role === 'teacher') {
                btnTeacher.className = "px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all duration-300 bg-indigo-600 text-white shadow-sm";
                btnDirector.className = "px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all duration-300 text-indigo-300 hover:text-white";
                bannerText.innerHTML = "คุณกำลังเข้าใช้งานในฐานะ: <strong>คุณครูผู้สอน</strong> (ส่งแผนการสอนออนไลน์ และคลิกจองนิเทศบนตารางสอนได้)";
                bannerIcon.className = "bg-indigo-100 p-2 rounded-full text-indigo-600";
                bannerIcon.innerHTML = `<i data-lucide="user" class="w-5 h-5"></i>`;
                logoutBtn.classList.add('hidden');
                
                if (lockIcon) lockIcon.setAttribute('data-lucide', appState.isDirectorLoggedIn ? 'unlock' : 'lock');
            } else {
                btnDirector.className = "px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all duration-300 bg-emerald-600 text-white shadow-sm";
                btnTeacher.className = "px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all duration-300 text-indigo-300 hover:text-white";
                bannerText.innerHTML = "คุณกำลังเข้าใช้งานในฐานะ: <strong>ผู้อำนวยการโรงเรียน (ผู้ประเมิน)</strong> (สามารถประเมินแผน, แนบไฟล์กลับ, และอนุมัติจองนิเทศ)";
                bannerIcon.className = "bg-amber-100 p-2 rounded-full text-amber-600";
                bannerIcon.innerHTML = `<i data-lucide="award" class="w-5 h-5"></i>`;
                logoutBtn.classList.remove('hidden');

                if (lockIcon) lockIcon.setAttribute('data-lucide', 'unlock');
            }

            lucide.createIcons();
            renderAll();
            showToast(`สลับโหมดเป็น: ${role === 'teacher' ? 'คุณครู' : 'ผู้อำนวยการ'}`);
        }

        function openLoginModal() {
            document.getElementById('director-login-modal').classList.remove('hidden');
            document.getElementById('login-error-msg').classList.add('hidden');
        }

        function closeLoginModal() {
            document.getElementById('director-login-modal').classList.add('hidden');
        }

        function submitDirectorLogin(e) {
            e.preventDefault();
            const userVal = document.getElementById('login-username').value.trim();
            const passVal = document.getElementById('login-password').value.trim();

            if (userVal === 'director' && passVal === '123456') {
                appState.isDirectorLoggedIn = true;
                closeLoginModal();
                showToast('เข้าสู่ระบบผู้บริหารสำเร็จ!');
                switchRole('director');
            } else {
                document.getElementById('login-error-msg').classList.remove('hidden');
            }
        }

        function logoutDirector() {
            appState.isDirectorLoggedIn = false;
            showToast('ออกจากระบบผู้อำนวยการแล้ว');
            switchRole('teacher');
        }

        function switchTab(tabId) {
            appState.activeTab = tabId;
            
            document.getElementById('tab-dashboard').classList.add('hidden');
            document.getElementById('tab-submit-plan').classList.add('hidden');
            document.getElementById('tab-booking').classList.add('hidden');
            document.getElementById('tab-database-sync').classList.add('hidden');

            document.getElementById(`tab-${tabId}`).classList.remove('hidden');

            const navs = ['dashboard', 'submit-plan', 'booking', 'database-sync'];
            navs.forEach(navName => {
                const navBtn = document.getElementById(`nav-${navName}`);
                if(navName === tabId) {
                    navBtn.className = "w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors bg-indigo-50 text-indigo-600";
                } else {
                    navBtn.className = "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors text-slate-600 hover:bg-slate-50 hover:text-indigo-600";
                }
            });

            renderAll();
        }

        function renderAll() {
            renderDashboardPlans();
            renderBookedSchedules();
            renderTimetableGrid();
            renderDatabaseSimulator();

            const approvedCount = appState.plans.filter(p => p.status === 'ตรวจแล้ว').length;
            const pendingCount = appState.plans.filter(p => p.status === 'รอตรวจ').length;
            
            document.getElementById('stat-approved').textContent = approvedCount;
            document.getElementById('stat-booked').textContent = appState.bookings.length;
            document.getElementById('badge-total-plans').textContent = appState.plans.length;
            document.getElementById('badge-pending-plans').textContent = pendingCount;
        }

        // ==========================================================
        // 🚀 อัปเดตฟังก์ชันเปิดลิงก์แบบเปิดในแท็บใหม่ (New Tab) ทันที 🚀
        // ==========================================================
        function openFileInNewTab(url) {
            if (url) {
                window.open(url, '_blank');
            } else {
                showToast('❌ ไม่พบที่อยู่ไฟล์แนบจริงออนไลน์ในขณะนี้');
            }
        }

        function renderDashboardPlans() {
            const tbody = document.getElementById('dashboard-plans-table-body');
            tbody.innerHTML = '';

            if (appState.plans.length === 0) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="6" class="text-center py-8 text-slate-400">
                            <i data-lucide="inbox" class="w-8 h-8 mx-auto mb-2 text-slate-300"></i>
                            ไม่มีประวัติการส่งแผนการสอนในระบบออนไลน์ขณะนี้
                        </td>
                    </tr>
                `;
                return;
            }

            appState.plans.forEach(plan => {
                const statusStyles = {
                    'ตรวจแล้ว': 'bg-emerald-100 text-emerald-800 border-emerald-200',
                    'แก้ไข': 'bg-rose-100 text-rose-800 border-rose-200',
                    'รอตรวจ': 'bg-amber-100 text-amber-800 border-amber-200'
                };

                let files = [];
                try { files = JSON.parse(plan.files_json); } catch(e) {}
                
                // แก้ไขให้หากมี Google Drive URL ให้เลือกใช้ก่อนเพื่อเปิดพรีวิวทันที หากไม่มีจึงใช้ลิงก์ในเซิร์ฟเวอร์
                const filesHtml = files.map(file => {
                    const finalUrl = file.google_drive_url ? file.google_drive_url : file.public_url;
                    return `
                        <button onclick="openFileInNewTab('${finalUrl}')" class="flex items-center gap-1.5 text-indigo-600 hover:text-indigo-900 font-semibold text-xs border border-indigo-100 bg-indigo-50/50 px-2.5 py-1 rounded-md mt-1 truncate max-w-[150px] transition-all hover:bg-indigo-100">
                            <i data-lucide="external-link" class="w-3 h-3"></i>
                            ${file.name}
                        </button>
                    `;
                }).join('');

                const cloudStatusClass = (plan.google_sheet_status || '').includes('สำเร็จ')
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : ((plan.google_sheet_status || '').includes('ถูกปฏิเสธสิทธิ์') || (plan.google_sheet_status || '').includes('ล้มเหลว'))
                        ? 'bg-amber-100 text-amber-800 border border-amber-200'
                        : 'bg-slate-100 text-slate-700 border border-slate-200';

                const cloudStatusBadge = (plan.google_sheet_status && plan.google_sheet_status !== 'ยังไม่เชื่อมต่อ') ? `
                    <div class="mt-1">
                        <span class="inline-flex max-w-[220px] truncate px-2 py-1 rounded-full text-[10px] font-bold ${cloudStatusClass}" title="${plan.google_sheet_status}">${plan.google_sheet_status}</span>
                    </div>
                ` : '';

                let dirFile = null;
                if (plan.director_file_json) {
                    try { dirFile = JSON.parse(plan.director_file_json); } catch(e) {}
                }

                const directorFileHtml = dirFile ? `
                    <div class="mt-1">
                        <button onclick="openFileInNewTab('${dirFile.public_url}')" class="flex items-center gap-1 text-emerald-600 hover:text-emerald-900 font-bold text-xs bg-emerald-50 px-2.5 py-1 rounded border border-emerald-100 inline-flex truncate max-w-[150px] transition-all hover:bg-emerald-100">
                            <i data-lucide="external-link" class="w-3 h-3"></i>
                            ${dirFile.name}
                        </button>
                    </div>
                ` : '<span class="text-slate-400 text-xs">-</span>';

                let actionBtnHtml = '';
                if (appState.currentRole === 'director') {
                    actionBtnHtml = `
                        <button onclick="openFeedbackModal('${plan.id}')" class="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-3 py-1.5 rounded-lg flex items-center gap-1 transition-all">
                            <i data-lucide="check-square" class="w-3.5 h-3.5"></i>
                            ตรวจประเมิน
                        </button>
                    `;
                } else {
                    actionBtnHtml = `
                        <button onclick="deletePlan('${plan.id}')" class="text-rose-600 hover:text-rose-900 hover:bg-rose-50 p-1.5 rounded-lg transition-colors" title="ลบแผนการสอน">
                            <i data-lucide="trash-2" class="w-4 h-4"></i>
                        </button>
                    `;
                }

                tbody.innerHTML += `
                    <tr class="hover:bg-slate-50/80 transition-colors">
                        <td class="py-4 px-4 font-medium text-slate-900">
                            <div>${plan.teacher}</div>
                            <div class="text-xs text-slate-400 mt-0.5 font-normal">${plan.subject}</div>
                        </td>
                        <td class="py-4 px-4">
                            <div class="text-slate-700 font-semibold">${plan.department}</div>
                            <div class="text-xs text-slate-500 mt-0.5">${plan.grade}</div>
                        </td>
                        <td class="py-4 px-4">
                            <div class="font-medium text-slate-800 line-clamp-1">${plan.unit}</div>
                            <div class="flex flex-wrap gap-1 mt-1">${filesHtml}</div>
                            ${cloudStatusBadge}
                        </td>
                        <td class="py-4 px-4">
                            <span class="inline-block px-2.5 py-1 text-xs font-semibold rounded-full border ${statusStyles[plan.status] || 'bg-slate-100'}">
                                ${plan.status}
                            </span>
                        </td>
                        <td class="py-4 px-4 text-center">
                            <p class="text-xs text-slate-600 italic max-w-[200px] truncate mx-auto" title="${plan.comments}">"${plan.comments}"</p>
                            <div class="mt-1 text-center justify-center flex">${directorFileHtml}</div>
                        </td>
                        <td class="py-4 px-4 text-right">
                            ${actionBtnHtml}
                        </td>
                    </tr>
                `;
            });
            lucide.createIcons();
        }

        function renderBookedSchedules() {
            const container = document.getElementById('booked-list-container');
            container.innerHTML = '';

            if (appState.bookings.length === 0) {
                container.innerHTML = `
                    <div class="col-span-2 text-center py-6 text-slate-400 bg-slate-50 rounded-xl border border-slate-100">
                        ไม่มีคิวจองนิเทศในระบบสัปดาห์นี้
                    </div>
                `;
                return;
            }

            appState.bookings.forEach(book => {
                container.innerHTML += `
                    <div class="bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-100 p-4 rounded-xl flex items-center justify-between shadow-sm">
                        <div class="flex items-center space-x-3">
                            <div class="bg-emerald-100 text-emerald-800 p-2.5 rounded-xl">
                                <i data-lucide="user-check" class="w-5 h-5"></i>
                            </div>
                            <div>
                                <h4 class="font-bold text-sm text-emerald-900">${book.teacher}</h4>
                                <p class="text-xs text-emerald-700">${book.subject}</p>
                                <p class="text-xs text-slate-500 mt-1 flex items-center gap-1">
                                    <i data-lucide="clock" class="w-3 h-3"></i>
                                    <strong>${book.day}</strong> • ${book.period}
                                </p>
                            </div>
                        </div>
                        <button onclick="cancelBooking('${book.id}')" class="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg transition-colors" title="ยกเลิกนัดหมาย">
                            <i data-lucide="calendar-x" class="w-4 h-4"></i>
                        </button>
                    </div>
                `;
            });
            lucide.createIcons();
        }

        function renderTimetableGrid() {
            const tbody = document.getElementById('interactive-timetable-body');
            tbody.innerHTML = '';

            const days = ['วันจันทร์', 'วันอังคาร', 'วันพุธ', 'วันพฤหัสบดี', 'วันศุกร์'];
            const dayTextClass = {
                'วันจันทร์': 'text-amber-600 font-bold', 'วันอังคาร': 'text-pink-600 font-bold', 'วันพุธ': 'text-emerald-600 font-bold', 'วันพฤหัสบดี': 'text-orange-600 font-bold', 'วันศุกร์': 'text-sky-600 font-bold'
            };

            const dayBgClass = {
                'วันจันทร์': 'bg-amber-50/40', 'วันอังคาร': 'bg-pink-50/40', 'วันพุธ': 'bg-emerald-50/40', 'วันพฤหัสบดี': 'bg-orange-50/40', 'วันศุกร์': 'bg-sky-50/40'
            };

            const periods = [
                'คาบ 1 (09.00-10.00)', 'คาบ 2 (10.00-11.00)', 'คาบ 3 (11.00-12.00)', 'คาบ 4 (13.00-14.00)', 'คาบ 5 (14.00-15.00)'
            ];

            days.forEach(day => {
                let rowHtml = `<tr class="border-b border-slate-200 hover:bg-slate-50 transition-colors">`;
                rowHtml += `<td class="py-4 px-2 font-bold border border-slate-200 ${dayBgClass[day]} ${dayTextClass[day]}">${day}</td>`;

                // คาบ 1-3
                for (let i = 0; i < 3; i++) {
                    rowHtml += buildCellHtml(day, periods[i]);
                }

                rowHtml += `<td class="bg-slate-100 text-slate-400 font-semibold border border-slate-200">พักกลางวัน</td>`;

                // คาบ 4-5
                for (let i = 3; i < 5; i++) {
                    rowHtml += buildCellHtml(day, periods[i]);
                }

                rowHtml += `</tr>`;
                tbody.innerHTML += rowHtml;
            });
        }

        function buildCellHtml(day, period) {
            const isBooked = appState.bookings.find(b => b.day === day && b.period === period);
            const isCurrentlySelected = (appState.selectedDay === day && appState.selectedPeriod === period);

            if (isBooked) {
                return `
                    <td class="py-3 px-2 border border-slate-200 bg-slate-200 text-slate-500 font-medium">
                        <div class="text-[10px] line-clamp-1 font-bold">${isBooked.teacher}</div>
                        <div class="text-[9px] line-clamp-1 text-slate-400">${isBooked.subject}</div>
                    </td>
                `;
            } else if (isCurrentlySelected) {
                return `
                    <td class="py-3 px-2 border border-slate-200 bg-indigo-500 text-white font-bold cursor-pointer transition-all scale-95 shadow-inner">
                        เลือกคาบนี้แล้ว
                    </td>
                `;
            } else {
                return `
                    <td onclick="selectTimetableCell('${day}', '${period}')" 
                        class="py-3 px-2 border border-slate-200 bg-white hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 cursor-pointer font-medium transition-all">
                        <span class="text-[10px] text-slate-300">ว่าง</span>
                    </td>
                `;
            }
        }

        function selectTimetableCell(day, period) {
            appState.selectedDay = day;
            appState.selectedPeriod = period;

            document.getElementById('display-day').value = day;
            document.getElementById('display-period').value = period;

            const submitBtn = document.getElementById('btn-submit-booking');
            submitBtn.disabled = false;
            submitBtn.className = "w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm px-6 py-3.5 rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer";

            renderTimetableGrid();
        }

        async function handleFormSubmission(e) {
            e.preventDefault();

            const teacher = document.getElementById('teacher-name').value;
            const department = document.getElementById('department-group').value;
            const grade = document.getElementById('grade-level').value;
            const subject = document.getElementById('subject-name').value;
            const unit = document.getElementById('learning-unit').value;
            const fileInput = document.getElementById('lesson-plan-files');

            if (fileInput.files.length === 0) {
                showToast('กรุณาแนบไฟล์แผนการสอนเพื่อประมวลผลออนไลน์');
                return;
            }

            const formData = new FormData();
            formData.append('teacher', teacher);
            formData.append('department', department);
            formData.append('grade', grade);
            formData.append('subject', subject);
            formData.append('unit', unit);
            for (let i = 0; i < fileInput.files.length; i++) {
                formData.append('files[]', fileInput.files[i]);
            }

            try {
                showToast('กำลังอัปโหลดไฟล์และประมวลผลข้อมูล...');
                const response = await fetch('index.php?api=submit_plan', {
                    method: 'POST',
                    body: formData
                });
                const result = await response.json();
                
                if (result.status === 'success') {
                    if (result.cloud_sync_warning) {
                        showToast(`บันทึกข้อมูลสำเร็จ แต่การซิงค์คลาวด์ล้มเหลว: ${result.cloud_status}`);
                    } else {
                        showToast(`สำเร็จ: บันทึกข้อมูลแผน และซิงค์ Google Cloud เรียบร้อย!`);
                    }
                    document.getElementById('plan-submission-form').reset();
                    await fetchAllData();
                    switchTab('dashboard');
                }
            } catch (err) {
                console.error("ผิดพลาดขณะส่งไฟล์ออนไลน์:", err);
            }
        }

        async function deletePlan(id) {
            if (confirm('คุณแน่ใจหรือไม่ว่าต้องการลบแผนการสอนออนไลน์รายการนี้?')) {
                const response = await fetch(`index.php?api=delete_plan&id=${id}`);
                const result = await response.json();
                if (result.status === 'success') {
                    showToast('ลบแผนการสอนออนไลน์สำเร็จ');
                    fetchAllData();
                }
            }
        }

        async function handleBookingSubmission(e) {
            e.preventDefault();

            const teacherName = document.getElementById('booking-teacher-name').value.trim();
            if (!teacherName) {
                showToast('กรุณากรอกชื่อ-นามสกุล ของคุณครูผู้ขอรับการนิเทศ');
                return;
            }

            if (!appState.selectedDay || !appState.selectedPeriod) {
                showToast('กรุณาคลิกเลือกคาบบนตารางเรียนก่อนกดยืนยัน');
                return;
            }

            const formData = new FormData();
            formData.append('teacher', teacherName);
            formData.append('day', appState.selectedDay);
            formData.append('period', appState.selectedPeriod);
            formData.append('subject', "แผนวิชาสอนของครู");

            const response = await fetch('index.php?api=add_booking', {
                method: 'POST',
                body: formData
            });
            const result = await response.json();

            if (result.status === 'success') {
                showToast('ทำการจองคิวนิเทศการสอนสำเร็จแล้ว!');
                appState.selectedDay = '';
                appState.selectedPeriod = '';
                document.getElementById('booking-teacher-name').value = '';
                document.getElementById('display-day').value = '';
                document.getElementById('display-period').value = '';
                
                const submitBtn = document.getElementById('btn-submit-booking');
                submitBtn.disabled = true;
                submitBtn.className = "w-full bg-slate-300 text-slate-500 cursor-not-allowed font-bold text-sm px-6 py-3.5 rounded-xl transition-all shadow-sm flex items-center justify-center gap-2";

                fetchAllData();
            } else {
                alert(result.message);
            }
        }

        async function cancelBooking(id) {
            const response = await fetch(`index.php?api=cancel_booking&id=${id}`);
            const result = await response.json();
            if (result.status === 'success') {
                showToast('ยกเลิกการจองนิเทศผ่านคลาวด์แล้ว');
                fetchAllData();
            }
        }

        function renderDatabaseSimulator() {
            const sqlPreview = document.getElementById('raw-sql-preview');
            sqlPreview.textContent = JSON.stringify(appState.plans, null, 2);

            const vault = document.getElementById('drive-sim-vault');
            vault.innerHTML = '';

            let fileCount = 0;
            appState.plans.forEach(plan => {
                let files = [];
                try { files = JSON.parse(plan.files_json); } catch(e) {}
                
                files.forEach(file => {
                    fileCount++;
                    const finalUrl = file.google_drive_url ? file.google_drive_url : file.public_url;
                    vault.innerHTML += `
                        <div class="flex items-center justify-between p-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200/50 rounded-xl transition-all">
                            <div class="flex items-center space-x-2.5 min-w-0">
                                <div class="bg-indigo-100 text-indigo-700 p-2 rounded-lg">
                                    <i data-lucide="file" class="w-4 h-4"></i>
                                </div>
                                <div class="min-w-0">
                                    <p class="text-xs font-bold text-slate-700 truncate">${file.name}</p>
                                    <p class="text-[9px] text-slate-400">ผู้ส่ง: ${plan.teacher} • ${file.size}</p>
                                </div>
                            </div>
                            <button onclick="openFileInNewTab('${finalUrl}')" class="text-xs text-indigo-600 font-bold hover:underline">
                                Open Link
                            </button>
                        </div>
                    `;
                });
            });

            if (fileCount === 0) {
                vault.innerHTML = `<p class="text-center text-xs text-slate-400 py-6">ไม่มีไฟล์อัปโหลดในคลังคลาวด์</p>`;
            }
            lucide.createIcons();
        }

        // เก็บ Modal ดั้งเดิมไว้รองรับกรณีพรีวิวทั่วไปอื่น ๆ
        function previewFile(fileName, filePath) {
            const modal = document.getElementById('preview-modal');
            const title = document.getElementById('modal-title');
            const content = document.getElementById('modal-content');

            title.textContent = `เปิดดูไฟล์: ${fileName}`;
            
            const ext = fileName.split('.').pop().toLowerCase();
            if (['png', 'jpg', 'jpeg', 'gif'].includes(ext)) {
                content.innerHTML = `<img src="${filePath}" class="max-w-full max-h-[60vh] object-contain rounded-xl shadow border" />`;
            } else {
                content.innerHTML = `
                    <div class="text-center max-w-sm p-6 bg-white border border-slate-200 rounded-2xl shadow-sm">
                        <i data-lucide="file-text" class="w-16 h-16 mx-auto text-indigo-500 mb-4 animate-pulse"></i>
                        <h4 class="font-bold text-slate-800 text-sm truncate">${fileName}</h4>
                        <p class="text-xs text-slate-400 mt-2">ไฟล์เอกสารนี้สามารถดาวน์โหลดลงคอมพิวเตอร์ของคุณเพื่อเปิดใช้งานได้ทันที</p>
                        <a href="${filePath}" download class="mt-4 inline-block bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-4 py-2 rounded-xl transition-all">
                            ดาวน์โหลดไฟล์ฉบับเต็ม
                        </a>
                    </div>
                `;
            }

            modal.classList.remove('hidden');
            lucide.createIcons();
        }

        function closePreviewModal() {
            document.getElementById('preview-modal').classList.add('hidden');
        }

        function openFeedbackModal(planId) {
            const plan = appState.plans.find(p => p.id == planId);
            if(!plan) return;

            document.getElementById('feedback-plan-id').value = planId;
            document.getElementById('director-comments').value = plan.comments !== '-' ? plan.comments : '';

            const statusRadios = document.getElementsByName('plan-status');
            for (let r of statusRadios) {
                if (r.value === plan.status) {
                    r.checked = true;
                }
            }

            document.getElementById('feedback-modal').classList.remove('hidden');
        }

        function closeFeedbackModal() {
            document.getElementById('feedback-modal').classList.add('hidden');
        }

        async function saveDirectorFeedback(e) {
            e.preventDefault();

            const planId = document.getElementById('feedback-plan-id').value;
            const comments = document.getElementById('director-comments').value;
            const statusRadios = document.getElementsByName('plan-status');
            const fileInput = document.getElementById('director-attach-file');
            let selectedStatus = 'ตรวจแล้ว';

            for (let r of statusRadios) {
                if (r.checked) {
                    selectedStatus = r.value;
                    break;
                }
            }

            const formData = new FormData();
            formData.append('id', planId);
            formData.append('status', selectedStatus);
            formData.append('comments', comments);
            if (fileInput.files.length > 0) {
                formData.append('director_file', fileInput.files[0]);
            }

            const response = await fetch('index.php?api=save_feedback', {
                method: 'POST',
                body: formData
            });
            const result = await response.json();

            if (result.status === 'success') {
                showToast('บันทึกผลการประเมินวิชาการและแจ้งกลับคุณครูผู้ส่งสำเร็จ!');
                closeFeedbackModal();
                fetchAllData();
            }
        }
    </script>
</body>
</html>