<?php
/**
 * Family looks: settings, rendering and placement overrides.
 *
 * Menus saved before family looks keep rendering exactly as they did; new menus
 * start on Minimal, light, cobalt; switching back to an older style is exact.
 */
define( 'ABSPATH', __DIR__ . '/' );
define( 'ABMM_OPTION_KEY', 'abmm_menus' );
define( 'ABMM_ARCHIVE_OPTION', 'abmm_archives' );
define( 'ABMM_VERSION', 'test' );
define( 'ABMM_PLUGIN_URL', 'https://example.test/wp-content/plugins/ashbi-mega-menu/' );
define( 'ABMM_PLUGIN_DIR', dirname( __DIR__ ) . '/' );

$GLOBALS['abmm_test_options'] = array();
$GLOBALS['abmm_test_inline']  = array();
$GLOBALS['abmm_test_admin']   = true;
$GLOBALS['abmm_test_is_admin'] = false;
$_SERVER['REQUEST_URI']       = '/';

function __( $text ) { return $text; }
function _x( $text ) { return $text; }
function esc_html__( $text ) { return esc_html( $text ); }
function esc_attr__( $text ) { return esc_attr( $text ); }
function esc_attr_x( $text ) { return esc_attr( $text ); }
function esc_html_e( $text ) { echo esc_html( $text ); }
function esc_attr_e( $text ) { echo esc_attr( $text ); }
function esc_html( $text ) { return htmlspecialchars( (string) $text, ENT_QUOTES, 'UTF-8' ); }
function esc_attr( $text ) { return htmlspecialchars( (string) $text, ENT_QUOTES, 'UTF-8' ); }
function esc_url_raw( $url ) { return preg_replace( '/[\x00-\x20"<>`]+/', '', trim( (string) $url ) ); }
function esc_url( $url ) { return htmlspecialchars( esc_url_raw( $url ), ENT_QUOTES, 'UTF-8' ); }
function wp_kses_no_null( $text ) { return str_replace( "\0", '', (string) $text ); }
function wp_kses( $html ) { return $html; }
function sanitize_text_field( $text ) { return trim( preg_replace( '/[\r\n\t ]+/', ' ', strip_tags( (string) $text ) ) ); }
function sanitize_key( $key ) { return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) $key ) ); }
function sanitize_html_class( $class ) { return preg_replace( '/[^A-Za-z0-9_-]/', '', (string) $class ); }
function sanitize_hex_color( $color ) { return preg_match( '/^#([A-Fa-f0-9]{3}){1,2}$/', (string) $color ) ? $color : null; }
function absint( $n ) { return abs( (int) $n ); }
function wp_parse_args( $args, $defaults = array() ) { return array_merge( $defaults, (array) $args ); }
function wp_parse_url( $url, $component = -1 ) { return parse_url( $url, $component ); }
function wp_unslash( $value ) { return $value; }
function home_url( $path = '' ) { return 'https://example.test' . $path; }
function admin_url( $path = '' ) { return 'https://example.test/wp-admin/' . $path; }
function add_query_arg( $args, $url ) { return $url . '?' . http_build_query( $args ); }
function wp_generate_password( $length = 12 ) { return substr( md5( uniqid( '', true ) ), 0, $length ); }
function wp_strip_all_tags( $text ) { return strip_tags( (string) $text ); }
function wp_json_encode( $data ) { return json_encode( $data ); }
function is_preview() { return false; }
function get_bloginfo() { return 'Example Site'; }
function is_admin() { return $GLOBALS['abmm_test_is_admin']; }
function get_post_status() { return 'publish'; }
function current_user_can() { return $GLOBALS['abmm_test_admin']; }
function add_action() {}
function add_filter() {}
function apply_filters( $tag, $value ) { return $value; }
function wp_register_style() {}
function wp_register_script() {}
function wp_enqueue_style() {}
function wp_enqueue_script() {}
function wp_localize_script() {}
function wp_add_inline_script() {}
function wp_print_inline_script_tag( $js ) { $GLOBALS['abmm_test_late_script'] = $js; }
function wp_add_inline_style( $handle, $css ) { $GLOBALS['abmm_test_inline'][ $handle ] = ( $GLOBALS['abmm_test_inline'][ $handle ] ?? '' ) . $css; }
function wp_upload_dir() { return array( 'error' => 'none' ); }
function abmm_menu_search_strings() { return array(); }
function abmm_contextual_navigation_enabled() { return false; }
function get_option( $key, $default = false ) { return $GLOBALS['abmm_test_options'][ $key ] ?? $default; }
function update_option( $key, $value ) { $GLOBALS['abmm_test_options'][ $key ] = $value; return true; }
function wp_cache_delete() {}
function is_wp_error( $value ) { return false; }

require_once dirname( __DIR__ ) . '/includes/class-abmm-icons.php';
require_once dirname( __DIR__ ) . '/includes/class-abmm-data.php';
require_once dirname( __DIR__ ) . '/includes/class-abmm-style.php';

function verify_look( $condition, $message ) {
	if ( ! $condition ) {
		fwrite( STDERR, "FAIL: $message\n" );
		exit( 1 );
	}
}

$data = ABMM_Data::instance();
$base = array( 'title' => 'Main', 'items' => array( array( 'id' => 'products', 'label' => 'Products', 'type' => 'mega', 'categories' => array( array( 'id' => 'c1', 'title' => 'Finance', 'groups' => array( array( 'title' => 'Get paid', 'links' => array( array( 'id' => 'l1', 'label' => 'Invoices', 'url' => '/invoices/' ) ) ) ) ) ) ) ) );

// ---- Settings ----------------------------------------------------------------

verify_look( array( 'minimal', 'editorial', 'bold', 'glass' ) === ABMM_Data::LOOKS, 'The four family looks, in order.' );
verify_look( array( 'light', 'dark', 'auto' ) === ABMM_Data::THEMES, 'The three themes, in order.' );
verify_look( '#2457ff' === ABMM_Data::FAMILY_ACCENT, 'Cobalt is the family accent.' );

// A menu saved before family looks: no family look, every older field unchanged.
$older_raw = array_merge( $base, array( 'settings' => array_merge( ABMM_Data::default_settings(), ABMM_Data::design_presets()['soft']['values'], array( 'preset' => 'soft' ) ) ) );
unset( $older_raw['settings']['look'], $older_raw['settings']['theme'], $older_raw['settings']['look_accent'], $older_raw['settings']['look_colors'] );
$older = $data->sanitize_menu( $older_raw );
verify_look( '' === $older['settings']['look'], 'An older menu has no family look.' );
verify_look( 'light' === $older['settings']['theme'], 'An older menu defaults to the light theme.' );
verify_look( '' === $older['settings']['look_accent'], 'An older menu has no look accent.' );
verify_look( array() === $older['settings']['look_colors'], 'An older menu has no look colours.' );
verify_look( 'soft' === $older['settings']['preset'], 'The older preset is kept.' );
foreach ( ABMM_Data::design_presets()['soft']['values'] as $key => $value ) {
	verify_look( $value === $older['settings'][ $key ], "Older field $key is unchanged." );
}

// New menus start on the family look.
$new = ABMM_Data::new_menu_settings();
verify_look( 'minimal' === $new['look'] && 'light' === $new['theme'] && '#2457ff' === $new['look_accent'], 'New menus: Minimal, light, cobalt.' );
verify_look( '' === ABMM_Data::default_settings()['look'], 'Defaults (which fill gaps in existing menus) never add a look.' );

// Sanitising.
$odd = $data->sanitize_menu( array_merge( $base, array( 'settings' => array( 'look' => 'neon', 'theme' => 'sepia', 'look_accent' => 'blue', 'look_colors' => array( 'panel_bg' => '#fff', 'accent' => '#000', 'bogus' => '#111', 'text_color' => 'red' ) ) ) ) );
verify_look( '' === $odd['settings']['look'], 'An unknown look becomes the older style.' );
verify_look( 'light' === $odd['settings']['theme'], 'An unknown theme becomes light.' );
verify_look( '' === $odd['settings']['look_accent'], 'An invalid look accent is dropped.' );
verify_look( array( 'panel_bg' => '#fff' ) === $odd['settings']['look_colors'], 'Look colours keep only known colour keys with valid values: ' . json_encode( $odd['settings']['look_colors'] ) );
$scalar = $data->sanitize_menu( array_merge( $base, array( 'settings' => array( 'look' => array( 'bold' ), 'look_colors' => 'panel_bg' ) ) ) );
verify_look( '' === $scalar['settings']['look'] && array() === $scalar['settings']['look_colors'], 'Non-scalar look and non-array colours are ignored.' );
verify_look( ! in_array( 'accent', ABMM_Data::look_color_keys(), true ), 'The accent has its own key, not a look colour.' );
foreach ( array( 'sidebar_bg', 'active_bg', 'panel_bg', 'header_bg', 'text_color', 'nav_link_color', 'nav_hover_color', 'muted_color', 'border_color', 'cta_text', 'icon_color', 'icon_hover_color', 'icon_active_color', 'icon_background', 'icon_border_color' ) as $key ) {
	verify_look( in_array( $key, ABMM_Data::look_color_keys(), true ), "$key can be changed on a family look." );
}

// Switching to a family look never touches the older style; switching back is exact.
$switched_raw = $older;
$switched_raw['settings']['look']        = 'bold';
$switched_raw['settings']['look_accent'] = '#e11d48';
$switched_raw['settings']['look_colors'] = array( 'panel_bg' => '#fafafa' );
$switched = $data->sanitize_menu( $switched_raw );
verify_look( 'bold' === $switched['settings']['look'] && '#e11d48' === $switched['settings']['look_accent'], 'The family look and its accent are stored.' );
verify_look( 'soft' === $switched['settings']['preset'], 'The older preset is kept while a family look is on.' );
foreach ( ABMM_Data::design_presets()['soft']['values'] as $key => $value ) {
	verify_look( $value === $switched['settings'][ $key ], "Older field $key is untouched by the family look." );
}
$back_raw = $switched;
$back_raw['settings']['look'] = '';
$back = $data->sanitize_menu( $back_raw );
$compare = $back['settings'];
unset( $compare['look_accent'], $compare['look_colors'] );
$expect = $older['settings'];
unset( $expect['look_accent'], $expect['look_colors'] );
verify_look( $expect === $compare, 'Switching back restores the older style exactly.' );

// resolve_look().
$menu_bold = array( 'look' => 'bold', 'theme' => 'dark', 'look_accent' => '#123456', 'accent' => '#1a73e8' );
verify_look( array( 'look' => 'bold', 'theme' => 'dark', 'accent' => '#123456' ) === ABMM_Data::resolve_look( $menu_bold ), 'The menu decides when nothing overrides it.' );
verify_look( array( 'look' => 'glass', 'theme' => 'auto', 'accent' => '#123456' ) === ABMM_Data::resolve_look( $menu_bold, array( 'look' => 'glass', 'theme' => 'auto' ) ), 'A placement override wins.' );
verify_look( array( 'look' => 'bold', 'theme' => 'dark', 'accent' => '#123456' ) === ABMM_Data::resolve_look( $menu_bold, array( 'look' => '', 'theme' => 'sepia' ) ), 'Empty or unknown overrides use the menu.' );
verify_look( 'glass' === ABMM_Data::resolve_look( array( 'look' => '', 'accent' => '#c2410c' ), array( 'look' => 'glass' ) )['look'], 'An override can put an older-style menu in a family look.' );
verify_look( '#c2410c' === ABMM_Data::resolve_look( array( 'look' => '', 'accent' => '#c2410c' ), array( 'look' => 'glass' ) )['accent'], 'Without a look accent, the menu accent is used.' );
verify_look( '#2457ff' === ABMM_Data::resolve_look( array( 'look' => 'minimal' ) )['accent'], 'Without any accent, cobalt is used.' );
verify_look( '' === ABMM_Data::resolve_look( array( 'look' => 'glass', 'render_mode' => 'emm-classic' ), array( 'look' => 'bold' ) )['look'], 'Classic menus never get a family look.' );
verify_look( '' === ABMM_Data::resolve_look( array() )['look'] && 'light' === ABMM_Data::resolve_look( array() )['theme'], 'No settings: older style, light.' );

// Copies and conversions.
$copy = $data->duplicate_menu_data( array_merge( $base, array( 'settings' => array( 'look' => 'glass', 'theme' => 'auto', 'look_accent' => '#123456', 'look_colors' => array( 'header_bg' => '#000000' ) ) ) ) );
verify_look( 'glass' === $copy['settings']['look'] && 'auto' === $copy['settings']['theme'] && '#123456' === $copy['settings']['look_accent'] && array( 'header_bg' => '#000000' ) === $copy['settings']['look_colors'], 'A duplicate keeps its look.' );
$converted = $data->convert_nav_menu_items( array( array( 'id' => 1, 'parent' => 0, 'title' => 'Home', 'url' => 'https://example.test/', 'target' => '', 'xfn' => '', 'classes' => array(), 'description' => '', 'type' => 'custom', 'status' => 'publish' ) ), 'Imported' );
$converted_menu = $converted['menu'] ?? $converted;
verify_look( 'minimal' === ( $converted_menu['settings']['look'] ?? null ), 'A menu converted from a WordPress menu is a new Ashbi menu, so it starts on Minimal.' );

echo "Family looks: settings passed.\n";
