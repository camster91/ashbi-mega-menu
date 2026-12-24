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
if ( ! function_exists( 'add_shortcode' ) ) { function add_shortcode() {} }
function shortcode_atts( $pairs, $atts ) { return array_merge( $pairs, array_intersect_key( (array) $atts, $pairs ) ); }
function add_filter() {}
function apply_filters( $tag, $value ) { return $value; }
function wp_register_style( $handle, $src = '', $deps = array() ) { $GLOBALS['abmm_test_registered'][ $handle ] = $deps; }
function wp_register_script() {}
function wp_enqueue_style( $handle ) { $GLOBALS['abmm_test_enqueued'][ $handle ] = true; }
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
require_once dirname( __DIR__ ) . '/includes/class-abmm-frontend.php';
require_once dirname( __DIR__ ) . '/includes/class-abmm-classic.php';
require_once dirname( __DIR__ ) . '/includes/class-abmm-classic-icons.php';
require_once dirname( __DIR__ ) . '/includes/class-abmm-shortcode.php';
require_once dirname( __DIR__ ) . '/includes/class-abmm-block.php';
require_once dirname( __DIR__ ) . '/includes/class-abmm-elementor.php';

function verify_look( $condition, $message ) {
	if ( ! $condition ) {
		fwrite( STDERR, "FAIL: $message\n" );
		exit( 1 );
	}
}

$data = ABMM_Data::instance();
$base = array( 'title' => 'Main', 'items' => array( array( 'id' => 'products', 'label' => 'Products', 'type' => 'mega', 'categories' => array( array( 'id' => 'c1', 'title' => 'Finance', 'groups' => array( array( 'title' => 'Get paid', 'links' => array( array( 'id' => 'l1', 'label' => 'Invoices', 'url' => '/invoices/' ) ) ) ) ) ) ) ) );

// ---- Settings ----------------------------------------------------------------

verify_look( array( 'minimal', 'editorial', 'bold', 'glass', 'glow', 'brutal', 'aura' ) === ABMM_Data::looks(), 'The seven family looks, in order, from the kit list.' );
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
verify_look( 'minimal' === $odd['settings']['look'], 'An unknown look stays a family look: Minimal (kit 1.1.0).' );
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
verify_look( array( 'look' => 'bold', 'theme' => 'dark', 'accent' => '#123456', 'corners' => '', 'shadow' => '' ) === ABMM_Data::resolve_look( $menu_bold ), 'The menu decides when nothing overrides it.' );
verify_look( array( 'look' => 'glass', 'theme' => 'auto', 'accent' => '#123456', 'corners' => '', 'shadow' => '' ) === ABMM_Data::resolve_look( $menu_bold, array( 'look' => 'glass', 'theme' => 'auto' ) ), 'A placement override wins.' );
verify_look( array( 'look' => 'bold', 'theme' => 'dark', 'accent' => '#123456', 'corners' => '', 'shadow' => '' ) === ABMM_Data::resolve_look( $menu_bold, array( 'look' => '', 'theme' => 'sepia' ) ), 'Empty or unknown overrides use the menu.' );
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

// ---- Rendering -----------------------------------------------------------------

$frontend = ABMM_Frontend::instance();
$branded  = array_merge(
	$base,
	array(
		'cta'   => array( 'label' => 'Start', 'url' => '/start/', 'show' => true ),
		'brand' => array( 'show' => true, 'title' => 'Acme', 'url' => '/', 'logo_url' => '/logo.png', 'logo_dark_url' => '/logo-dark.png' ),
	)
);
$render_menu = static function ( $menu, $args = array(), $id = 'm' ) use ( $data, $frontend ) {
	$GLOBALS['abmm_test_options'][ ABMM_OPTION_KEY ] = array( $id => $data->sanitize_menu( $menu ) );
	$reset = new ReflectionProperty( 'ABMM_Frontend', 'render_sequence' );
	$reset->setValue( $frontend, 0 );
	return $frontend->render( $id, $args );
};
$older_menu = static function ( $preset ) use ( $branded ) {
	return array_merge( $branded, array( 'settings' => array_merge( ABMM_Data::default_settings(), ABMM_Data::design_presets()[ $preset ]['values'], array( 'preset' => $preset ) ) ) );
};

// Older styles render exactly as they did before family looks (fixtures captured from 1.4.0).
$fixtures = __DIR__ . '/fixtures/family-looks';
foreach ( array( 'classic', 'dark', 'editorial', 'glass' ) as $preset ) {
	// Column title IDs are unique per request (uniqid), so they are normalised.
	$html = preg_replace( '/abmm-col-title-[0-9a-f]+/', 'abmm-col-title-ID', $render_menu( $older_menu( $preset ) ) );
	if ( getenv( 'ABMM_CAPTURE' ) ) {
		if ( ! is_dir( $fixtures ) ) {
			mkdir( $fixtures, 0777, true );
		}
		file_put_contents( "$fixtures/older-$preset.html", $html );
		continue;
	}
	if ( file_get_contents( "$fixtures/older-$preset.html" ) !== $html ) {
		file_put_contents( sys_get_temp_dir() . "/abmm-older-$preset.html", $html );
	}
	verify_look( file_get_contents( "$fixtures/older-$preset.html" ) === $html, "The older $preset style renders exactly as before (actual in " . sys_get_temp_dir() . "/abmm-older-$preset.html)." );
	verify_look( false === strpos( $html, 'abmmk-' ), "The older $preset style gets no kit markup." );
}
if ( getenv( 'ABMM_CAPTURE' ) ) {
	echo "Captured older-style fixtures.\n";
	exit( 0 );
}

$family = static function ( $look, $theme = 'light', $extra = array() ) use ( $branded ) {
	return array_merge( $branded, array( 'settings' => array_merge( ABMM_Data::new_menu_settings(), array( 'look' => $look, 'theme' => $theme ), $extra ) ) );
};
$style_of = static function ( $html ) {
	return preg_match( '/<div class="abmm-header[^"]*"[^>]*style="([^"]*)"/', $html, $m ) ? html_entity_decode( $m[1] ) : '';
};
$classes_of = static function ( $html ) {
	return preg_match( '/<div class="(abmm-header[^"]*)"/', $html, $m ) ? $m[1] : '';
};

// A family-look menu with no corners renders exactly as before Corners (fixture captured from main).
foreach ( array( 'glass' => 'dark', 'minimal' => 'light' ) as $fixture_look => $fixture_theme ) {
	$html = preg_replace( '/abmm-col-title-[0-9a-f]+/', 'abmm-col-title-ID', $render_menu( $family( $fixture_look, $fixture_theme ) ) );
	if ( getenv( 'ABMM_CAPTURE_FAMILY' ) ) {
		file_put_contents( "$fixtures/family-$fixture_look.html", $html );
		continue;
	}
	verify_look( file_get_contents( "$fixtures/family-$fixture_look.html" ) === $html, "A $fixture_look menu without corners renders exactly as before." );
}
if ( getenv( 'ABMM_CAPTURE_FAMILY' ) ) {
	echo "Captured family fixtures.\n";
	exit( 0 );
}

$bold = $render_menu( $family( 'bold', 'dark', array( 'look_accent' => '#ffd400' ) ) );
verify_look( false !== strpos( $classes_of( $bold ), 'abmmk-ui' ) && false !== strpos( $classes_of( $bold ), 'abmm-family' ), 'A family look adds the kit wrapper classes.' );
verify_look( false !== strpos( $bold, 'data-abmmk-look="bold"' ) && false !== strpos( $bold, 'data-abmmk-theme="dark"' ), 'The look and theme are on the wrapper.' );
$vars = $style_of( $bold );
verify_look( false !== strpos( $vars, '--abmm-accent:#ffd400' ), 'The look accent is printed: ' . $vars );
verify_look( false !== strpos( $vars, '--abmm-accent-ink:#000000' ), 'A light accent gets black text on it.' );
verify_look( false !== strpos( $style_of( $render_menu( $family( 'bold' ) ) ), '--abmm-accent-ink:#ffffff' ), 'Cobalt gets white text on it.' );
foreach ( array( '--abmm-sidebar-bg', '--abmm-panel-bg', '--abmm-header-bg', '--abmm-text:', '--abmm-radius', '--abmm-border:', '--abmm-muted:' ) as $token ) {
	verify_look( false === strpos( $vars, $token ), "A family look leaves $token to the look." );
}
foreach ( array( '--abmm-grid-cols', '--abmm-panel-width', '--abmm-sidebar-width', '--abmm-z-index', '--abmm-icon-default-size' ) as $token ) {
	verify_look( false !== strpos( $vars, $token ), "Layout token $token still applies on a family look." );
}
$custom = $style_of( $render_menu( $family( 'minimal', 'light', array( 'look_colors' => array( 'panel_bg' => '#fafafa' ) ) ) ) );
verify_look( false !== strpos( $custom, '--abmm-panel-bg:#fafafa' ), 'A colour changed on a family look is printed.' );
verify_look( '#000000' === ABMM_Frontend::accent_ink( '#ffd400' ) && '#ffffff' === ABMM_Frontend::accent_ink( '#2457ff' ) && '#ffffff' === ABMM_Frontend::accent_ink( '#000' ), 'Accent ink picks the higher-contrast text colour.' );

// Older look and shadow classes stay off family looks, so the look owns its panel.
$family_editorial = $render_menu( $family( 'minimal', 'light', array( 'preset' => 'editorial', 'shadow' => 'medium' ) ) );
verify_look( false === strpos( $family_editorial, 'abmm-look--' ), 'A family look never gets an older look class.' );
verify_look( false === strpos( $family_editorial, 'abmm-shadow--medium' ) && false !== strpos( $family_editorial, 'abmm-shadow--look' ), 'A family look uses its own shadow, not the older shadow setting.' );

// Accent as text: the accent itself when it reads on the surface, else darkened (light) or lightened (dark) until it does.
$contrast = static function ( $a, $b ) {
	$lum = static function ( $hex ) {
		$hex = ltrim( $hex, '#' );
		$l   = 0;
		foreach ( array( 0.2126, 0.7152, 0.0722 ) as $i => $w ) {
			$c  = hexdec( substr( $hex, $i * 2, 2 ) ) / 255;
			$l += $w * ( $c <= 0.03928 ? $c / 12.92 : ( ( $c + 0.055 ) / 1.055 ) ** 2.4 );
		}
		return $l;
	};
	$x = $lum( $a );
	$y = $lum( $b );
	return ( max( $x, $y ) + 0.05 ) / ( min( $x, $y ) + 0.05 );
};
verify_look( '#2457ff' === ABMM_Frontend::accent_text( '#2457ff', '#ffffff' ), 'Cobalt already reads on white, so it stays as it is.' );
foreach ( array( '#ffd400', '#7fd1ff', '#2457ff', '#000000', '#ffffff' ) as $accent ) {
	verify_look( $contrast( ABMM_Frontend::accent_text( $accent, '#ffffff' ), '#ffffff' ) >= 4.5, "Accent text for $accent reads on white." );
	verify_look( $contrast( ABMM_Frontend::accent_text( $accent, '#111114' ), '#111114' ) >= 4.5, "Accent text for $accent reads on the dark bar." );
	verify_look( $contrast( ABMM_Frontend::accent_text( $accent, '#16161a' ), '#16161a' ) >= 4.5, "Accent text for $accent reads on dark panels." );
}
$yellow_vars = $style_of( $render_menu( $family( 'minimal', 'light', array( 'look_accent' => '#ffd400' ) ) ) );
verify_look( 1 === preg_match( '/--abmm-accent-text:#[0-9a-f]{6};/', $yellow_vars ) && 1 === preg_match( '/--abmm-accent-text-dark:#[0-9a-f]{6};/', $yellow_vars ), 'A family look prints the accent as readable text for light and dark surfaces.' );

// Logos per theme.
$dark_logo = $render_menu( $family( 'minimal', 'dark' ) );
verify_look( false !== strpos( $dark_logo, '/logo-dark.png' ) && false === strpos( $dark_logo, 'src="/logo.png"' ), 'The dark theme shows only the dark logo.' );
$light_logo = $render_menu( $family( 'minimal', 'light' ) );
verify_look( false !== strpos( $light_logo, 'src="/logo.png"' ) && false === strpos( $light_logo, '/logo-dark.png' ), 'The light theme shows only the normal logo.' );
$auto_logo = $render_menu( $family( 'minimal', 'auto' ) );
verify_look( false !== strpos( $auto_logo, 'abmm-logo--light' ) && false !== strpos( $auto_logo, 'abmm-logo--dark' ), 'The auto theme outputs both logos for CSS to pick.' );
verify_look( substr_count( $auto_logo, 'class="abmm-nav__brand ' ) === substr_count( $light_logo, 'class="abmm-nav__brand ' ), 'The auto theme prints each brand link once, with both logos inside it.' );
verify_look( 1 === substr_count( $auto_logo, 'abmm-logo--dark' ) / max( 1, substr_count( $light_logo, 'class="abmm-nav__brand ' ) ), 'One dark logo per brand link.' );
$no_dark = $branded;
$no_dark['brand']['logo_dark_url'] = '';
$no_dark['settings'] = array_merge( ABMM_Data::new_menu_settings(), array( 'theme' => 'auto' ) );
$no_dark_html = $render_menu( $no_dark );
verify_look( false === strpos( $no_dark_html, 'abmm-logo--dark' ) && false !== strpos( $no_dark_html, 'src="/logo.png"' ), 'Without a dark logo, the normal logo shows in every theme.' );

// Classic menus never get a family look.
$classic_menu = $family( 'glass' );
$classic_menu['settings']['render_mode'] = 'emm-classic';
verify_look( false === strpos( $render_menu( $classic_menu ), 'abmmk-ui' ), 'A Classic menu renders without the kit wrapper.' );

// Assets: registered always, enqueued only for family looks.
$GLOBALS['abmm_test_enqueued'] = array();
$GLOBALS['abmm_test_options'][ ABMM_OPTION_KEY ] = array( 'old' => $data->sanitize_menu( $older_menu( 'classic' ) ) );
$frontend->register_assets();
verify_look( isset( $GLOBALS['abmm_test_registered']['abmm-kit'], $GLOBALS['abmm_test_registered']['abmm-looks'] ), 'The kit and looks styles are registered.' );
verify_look( in_array( 'abmm-kit', $GLOBALS['abmm_test_registered']['abmm-looks'], true ) && in_array( 'abmm-frontend', $GLOBALS['abmm_test_registered']['abmm-looks'], true ), 'The looks style loads after the kit and the menu styles.' );
verify_look( empty( $GLOBALS['abmm_test_enqueued']['abmm-looks'] ), 'A site with only older-style menus never loads the looks style.' );
$GLOBALS['abmm_test_options'][ ABMM_OPTION_KEY ] = array( 'new' => $data->sanitize_menu( $family( 'glass' ) ) );
$frontend->register_assets();
verify_look( ! empty( $GLOBALS['abmm_test_enqueued']['abmm-looks'] ) && ! empty( $GLOBALS['abmm_test_enqueued']['abmm-kit'] ), 'A site with a family-look menu loads the looks early, in the head.' );

echo "Family looks: rendering passed.\n";

// ---- Placement overrides ---------------------------------------------------------

$store = static function ( $menu, $id = 'p' ) use ( $data, $frontend ) {
	$GLOBALS['abmm_test_options'][ ABMM_OPTION_KEY ] = array( $id => $data->sanitize_menu( $menu ) );
	$reset = new ReflectionProperty( 'ABMM_Frontend', 'render_sequence' );
	$reset->setValue( $frontend, 0 );
	return $id;
};
$soft = $older_menu( 'soft' );

// Shortcode.
$store( $soft );
$html = ABMM_Shortcode::instance()->shortcode( array( 'id' => 'p', 'look' => 'glass' ) );
verify_look( false !== strpos( $html, 'data-abmmk-look="glass"' ), 'The shortcode look= puts an older menu on a family look.' );
verify_look( false === strpos( $style_of( $html ), '--abmm-sidebar-bg' ) && false === strpos( $style_of( $html ), '--abmm-panel-bg' ), 'The shortcode look= drops the older preset colours.' );
$store( $soft );
$html = ABMM_Shortcode::instance()->shortcode( array( 'id' => 'p', 'look' => 'glass', 'theme' => 'dark' ) );
verify_look( false !== strpos( $html, 'data-abmmk-theme="dark"' ), 'The shortcode theme= picks the theme.' );
$store( $soft );
$html = ABMM_Shortcode::instance()->shortcode( array( 'id' => 'p', 'look' => 'neon' ) );
verify_look( false === strpos( $html, 'abmmk-ui' ), 'An unknown shortcode look falls back to the menu setting.' );
$store( $family( 'bold' ) );
$html = ABMM_Shortcode::instance()->shortcode( array( 'id' => 'p', 'theme' => 'auto' ) );
verify_look( false !== strpos( $html, 'data-abmmk-look="bold"' ) && false !== strpos( $html, 'data-abmmk-theme="auto"' ), 'theme= alone keeps the menu look and changes only the theme.' );

// Block.
$block_json = json_decode( file_get_contents( dirname( __DIR__ ) . '/src/blocks/mega-menu/block.json' ), true );
$built_json = json_decode( file_get_contents( dirname( __DIR__ ) . '/build/blocks/mega-menu/block.json' ), true );
foreach ( array( 'look', 'theme' ) as $attr ) {
	verify_look( array( 'type' => 'string', 'default' => '' ) === ( $block_json['attributes'][ $attr ] ?? null ) && $block_json['attributes'][ $attr ] === ( $built_json['attributes'][ $attr ] ?? null ), "The block has a '$attr' attribute, empty by default, in source and build." );
}
$store( $soft );
$html = ABMM_Block::instance()->render_block( array( 'menuId' => 'p', 'look' => 'editorial', 'theme' => 'dark' ), '', null );
verify_look( false !== strpos( $html, 'data-abmmk-look="editorial"' ) && false !== strpos( $html, 'data-abmmk-theme="dark"' ), 'Block look and theme reach the menu.' );
$store( $soft );
verify_look( false === strpos( ABMM_Block::instance()->render_block( array( 'menuId' => 'p' ), '', null ), 'abmmk-ui' ), 'A block without look settings uses the menu setting.' );
$edit_js = file_get_contents( dirname( __DIR__ ) . '/src/blocks/mega-menu/edit.js' );
verify_look( false !== strpos( $edit_js, "Use menu's setting" ) && false !== strpos( $edit_js, 'setAttributes({ look:' ) && false !== strpos( $edit_js, 'setAttributes({ theme:' ), 'The block editor offers look and theme pickers.' );

// Elementor widget, with a minimal stand-in for Elementor's classes.
eval( '
namespace Elementor;
class Controls_Manager { const SELECT = "select"; const SWITCHER = "switcher"; const RAW_HTML = "raw_html"; const COLOR = "color"; const NUMBER = "number"; const TAB_STYLE = "style"; }
class Group_Control_Typography { public static function get_type() { return "typography"; } }
abstract class Widget_Base {
	public $controls = array(); public $groups = array(); public $settings = array();
	public function start_controls_section( $id, $args ) {} public function end_controls_section() {}
	public function add_control( $id, $args ) { $this->controls[ $id ] = $args; }
	public function add_group_control( $type, $args ) { $this->groups[ $args["name"] ] = $args; }
	public function get_settings_for_display() { return $this->settings; }
	public function get_id() { return "abc123"; }
	public function test_register() { $this->register_controls(); }
	public function test_render() { ob_start(); $this->render(); return ob_get_clean(); }
}
class Widgets_Manager { public $widgets = array(); public function register( $w ) { $this->widgets[] = $w; } }
' );
$store( $soft );
$manager = new \Elementor\Widgets_Manager();
ABMM_Elementor::register_widget( $manager );
$widget = $manager->widgets[0];
$widget->test_register();
foreach ( array( 'abmm_look', 'abmm_theme' ) as $control ) {
	verify_look( isset( $widget->controls[ $control ] ) && '' === $widget->controls[ $control ]['default'] && 'style' === ( $widget->controls[ $control ]['tab'] ?? '' ), "The Elementor widget has a '$control' control on the Style tab, empty by default." );
}
verify_look( array( '', 'light', 'dark', 'auto' ) === array_keys( $widget->controls['abmm_theme']['options'] ?? array() ), 'The Elementor theme list is the menu setting, then the three themes.' );
$widget->settings = array( 'menu_id' => 'p', 'abmm_look' => 'bold', 'abmm_theme' => 'auto' );
$store( $soft );
$html = $widget->test_render();
verify_look( false !== strpos( $html, 'data-abmmk-look="bold"' ) && false !== strpos( $html, 'data-abmmk-theme="auto"' ), 'Elementor look and theme reach the menu.' );

echo "Family looks: placement passed.\n";

// ---- Corners and the new looks -----------------------------------------------------

foreach ( array( 'glow', 'brutal', 'aura' ) as $new_look ) {
	verify_look( $new_look === $data->sanitize_menu( $family( $new_look ) )['settings']['look'], "The $new_look look is saved." );
}
verify_look( '' === ABMM_Data::default_settings()['corners'], 'Corners default to the look default.' );
$cornered = $data->sanitize_menu( $family( 'glow', 'light', array( 'corners' => 'round' ) ) );
verify_look( 'round' === $cornered['settings']['corners'], 'Saved corners are kept.' );
verify_look( '' === $data->sanitize_menu( $family( 'glow', 'light', array( 'corners' => 'swiss' ) ) )['settings']['corners'], 'Unknown corners are dropped.' );
verify_look( '' === $data->sanitize_menu( $family( 'glow', 'light', array( 'corners' => array( 'round' ) ) ) )['settings']['corners'], 'Non-scalar corners are dropped.' );
// A look this version doesn't know (say, saved by a later version, then downgraded) stays a family look: Minimal.
verify_look( 'minimal' === $data->sanitize_menu( $family( 'swiss' ) )['settings']['look'], 'An unknown saved look becomes Minimal.' );
verify_look( 'round' === $data->sanitize_menu( $family( 'swiss', 'light', array( 'corners' => 'round' ) ) )['settings']['corners'], 'An unknown saved look keeps its corners.' );
verify_look( '' === $data->sanitize_menu( $family( '' ) )['settings']['look'], 'An older-style menu stays an older style.' );
$swiss = ABMM_Data::resolve_look( array( 'look' => 'swiss', 'corners' => 'round' ) );
verify_look( 'minimal' === $swiss['look'] && 'round' === $swiss['corners'], 'Rendering an unknown saved look uses Minimal and its corners.' );
verify_look( 'glow' === ABMM_Data::resolve_look( array( 'look' => 'glow' ), array( 'look' => 'swiss' ) )['look'], 'An unknown placement look uses the menu look.' );
verify_look( '' === ABMM_Data::resolve_look( array( 'look' => 'swiss', 'render_mode' => 'emm-classic' ) )['look'], 'Classic menus still ignore an unknown look.' );

$soft_corners = array( 'look' => 'glow', 'corners' => 'soft' );
verify_look( 'soft' === ABMM_Data::resolve_look( $soft_corners )['corners'], 'The menu corners are used.' );
verify_look( 'soft' === ABMM_Data::resolve_look( $soft_corners, array( 'corners' => '' ) )['corners'], 'An empty placement corners uses the menu setting.' );
verify_look( 'round' === ABMM_Data::resolve_look( $soft_corners, array( 'corners' => 'round' ) )['corners'], 'A placement corners wins.' );
verify_look( 'soft' === ABMM_Data::resolve_look( $soft_corners, array( 'corners' => 'swiss' ) )['corners'], 'An unknown placement corners uses the menu setting.' );
verify_look( '' === ABMM_Data::resolve_look( array( 'look' => 'glow', 'corners' => 'swiss' ) )['corners'], 'Unknown saved corners are ignored.' );
verify_look( '' === ABMM_Data::resolve_look( array( 'look' => '', 'corners' => 'round' ) )['corners'], 'An older-style menu ignores corners.' );
verify_look( '' === ABMM_Data::resolve_look( array( 'look' => 'glow', 'corners' => 'round', 'render_mode' => 'emm-classic' ), array( 'corners' => 'round' ) )['corners'], 'A Classic menu ignores corners.' );

verify_look( false !== strpos( $render_menu( $family( 'aura', 'light', array( 'corners' => 'round' ) ) ), 'data-abmmk-corners="round"' ), 'Saved corners are on the wrapper.' );
verify_look( false === strpos( $render_menu( $family( 'aura' ) ), 'data-abmmk-corners' ), 'No corners, no attribute.' );
$older_round = $older_menu( 'soft' );
$older_round['settings']['corners'] = 'round';
verify_look( false === strpos( $render_menu( $older_round ), 'corners' ), 'An older-style menu never prints corners.' );

$store( $family( 'brutal', 'light', array( 'corners' => 'soft' ) ) );
verify_look( false !== strpos( ABMM_Shortcode::instance()->shortcode( array( 'id' => 'p' ) ), 'data-abmmk-corners="soft"' ), 'A shortcode without corners= uses the menu corners.' );
$store( $family( 'brutal', 'light', array( 'corners' => 'soft' ) ) );
verify_look( false !== strpos( ABMM_Shortcode::instance()->shortcode( array( 'id' => 'p', 'corners' => 'sharp' ) ), 'data-abmmk-corners="sharp"' ), 'The shortcode corners= wins.' );
$store( $family( 'brutal', 'light', array( 'corners' => 'soft' ) ) );
verify_look( false !== strpos( ABMM_Block::instance()->render_block( array( 'menuId' => 'p', 'corners' => 'round' ), '', null ), 'data-abmmk-corners="round"' ), 'Block corners reach the menu.' );
verify_look( array( 'type' => 'string', 'default' => '' ) === ( $block_json['attributes']['corners'] ?? null ) && $block_json['attributes']['corners'] === ( $built_json['attributes']['corners'] ?? null ), 'The block has a corners attribute, empty by default, in source and build.' );
verify_look( false !== strpos( $edit_js, 'setAttributes({ corners:' ), 'The block editor offers a corners picker.' );
verify_look( false === strpos( $edit_js, "value: 'editorial'" ), 'The block editor reads looks from the kit list.' );
$widget = new ABMM_Elementor_Widget();
$widget->test_register();
verify_look( array( '', 'minimal', 'editorial', 'bold', 'glass', 'glow', 'brutal', 'aura' ) === array_keys( $widget->controls['abmm_look']['options'] ?? array() ), 'The Elementor look list is the menu setting, then the seven looks.' );
verify_look( array( '', 'sharp', 'soft', 'round' ) === array_keys( $widget->controls['abmm_corners']['options'] ?? array() ) && '' === $widget->controls['abmm_corners']['default'], 'The Elementor corners list is the menu setting, then sharp, soft, round.' );
$widget->settings = array( 'menu_id' => 'p', 'abmm_corners' => 'sharp' );
$store( $family( 'brutal', 'light', array( 'corners' => 'soft' ) ) );
verify_look( false !== strpos( $widget->test_render(), 'data-abmmk-corners="sharp"' ), 'Elementor corners reach the menu.' );

echo "Family looks: corners passed.\n";

// ---- Shadow and Font (kit 1.2.0) ---------------------------------------------------

$plain_family = $family( 'glow' );
$same_html    = static function ( $html ) { return preg_replace( '/abmm-col-title-[0-9a-f]+/', 'abmm-col-title-ID', $html ); };
$plain_html   = $same_html( $render_menu( $plain_family ) );
$no_key       = $plain_family;
unset( $no_key['settings']['look_shadow'] );
verify_look( $plain_html === $same_html( $render_menu( $no_key ) ) && false === strpos( $plain_html, 'data-abmmk-shadow' ) && false === strpos( $plain_html, 'data-abmm-font' ), 'No shadow and no font, no change to the markup.' );
verify_look( '' === ABMM_Data::default_settings()['look_shadow'], 'Shadow defaults to the look default.' );
foreach ( array( array( 'huge' ), 'huge', 'look', null ) as $bad ) {
	verify_look( '' === $data->sanitize_menu( $family( 'glow', 'light', array( 'look_shadow' => $bad ) ) )['settings']['look_shadow'], 'A bad shadow is dropped.' );
}
$hard = $family( 'glow', 'light', array( 'look_shadow' => 'hard' ) );
verify_look( 'hard' === $data->sanitize_menu( $hard )['settings']['look_shadow'] && 'medium' === $data->sanitize_menu( $hard )['settings']['shadow'], 'The shadow is saved beside the older one.' );
foreach ( array( '' => 'hard', 'look' => '', 'none' => 'none', 'huge' => 'hard', 'soft' => 'soft' ) as $placed => $shown ) {
	$html = $render_menu( $hard, array( 'shadow' => $placed ) );
	verify_look( '' === $shown ? false === strpos( $html, 'data-abmmk-shadow' ) : false !== strpos( $html, 'data-abmmk-shadow="' . $shown . '"' ), "Placement shadow '$placed' shows '$shown'." );
}
$older_hard = $older_menu( 'dark' );
$older_hard['settings']['look_shadow'] = 'hard';
$html = $render_menu( $older_hard, array( 'shadow' => 'soft' ) );
verify_look( false === strpos( $html, 'abmmk-shadow' ) && false !== strpos( $html, 'abmm-shadow--' . $older_hard['settings']['shadow'] ), 'An older style keeps its own shadow.' );
verify_look( '' === ABMM_Data::resolve_look( array( 'look' => 'glow', 'look_shadow' => 'hard', 'render_mode' => 'emm-classic' ), array( 'shadow' => 'soft' ) )['shadow'], 'A Classic menu has no shadow option.' );

$mono_menu = $family( 'glow', 'light', array( 'style' => array( 'font_family_mode' => 'mono' ) ) );
foreach ( array( 'theme' => 'inherit', 'serif' => 'serif', 'grotesk' => 'grotesk', 'mono' => 'mono', '' => '', 'comic' => '' ) as $placed => $shown ) {
	$html = $render_menu( $mono_menu, array( 'font' => $placed ) );
	verify_look( '' === $shown ? false === strpos( $html, 'data-abmm-font' ) : false !== strpos( $html, 'data-abmm-font="' . $shown . '"' ), "Placement font '$placed' prints '$shown'." );
	verify_look( false === strpos( $html, 'data-abmmk-font' ), 'Mega Menu never uses the kit font attribute.' );
}
verify_look( false !== strpos( $render_menu( $older_menu( 'dark' ), array( 'font' => 'mono' ) ), 'data-abmm-font="mono"' ), 'A placement font works on older styles.' );
verify_look( false === strpos( $render_menu( $mono_menu, array( 'font' => array( 'mono' ), 'shadow' => array( 'hard' ) ) ), 'data-abmm-font' ), 'Non-scalar placement values are ignored.' );

$store( $hard );
verify_look( 1 === preg_match( '/data-abmmk-shadow="none"[^>]*data-abmm-font="inherit"/', ABMM_Shortcode::instance()->shortcode( array( 'id' => 'p', 'shadow' => 'none', 'font' => 'theme' ) ) ), 'The shortcode shadow= and font= reach the menu.' );
$store( $hard );
verify_look( 1 === preg_match( '/data-abmmk-shadow="soft"[^>]*data-abmm-font="mono"/', ABMM_Block::instance()->render_block( array( 'menuId' => 'p', 'shadow' => 'soft', 'font' => 'mono' ), '', null ) ), 'The block shadow and font reach the menu.' );
$store( $hard );
verify_look( is_string( ABMM_Shortcode::instance()->shortcode( array( 'id' => 'p', 'shadow' => array( 'x' ), 'font' => array( 'x' ) ) ) ), 'Odd shortcode values are harmless.' );
foreach ( array( 'shadow', 'font' ) as $attr ) {
	verify_look( array( 'type' => 'string', 'default' => '' ) === ( $block_json['attributes'][ $attr ] ?? null ) && $block_json['attributes'][ $attr ] === ( $built_json['attributes'][ $attr ] ?? null ), "The block has a $attr attribute in source and build." );
}
verify_look( array( '', 'look', 'none', 'soft', 'hard' ) === array_keys( $widget->controls['abmm_shadow']['options'] ?? array() ), 'The Elementor shadow list.' );
verify_look( array( '', 'theme', 'serif', 'grotesk', 'mono' ) === array_keys( $widget->controls['abmm_font']['options'] ?? array() ), 'The Elementor font list.' );
verify_look( 'Use menu\'s setting' === $widget->controls['abmm_shadow']['options'][''] && '' === $widget->controls['abmm_font']['default'], 'Elementor starts on the menu setting.' );
$widget->settings = array( 'menu_id' => 'p', 'abmm_shadow' => 'none', 'abmm_font' => 'serif' );
$store( $hard );
verify_look( 1 === preg_match( '/data-abmmk-shadow="none"[^>]*data-abmm-font="serif"/', $widget->test_render() ), 'Elementor shadow and font reach the menu.' );

$front_css = file_get_contents( dirname( __DIR__ ) . '/assets/css/frontend.css' );
foreach ( array( 'inherit' => 'inherit', 'serif' => abmmk_kit_font_stack( 'serif' ), 'grotesk' => abmmk_kit_font_stack( 'grotesk' ), 'mono' => abmmk_kit_font_stack( 'mono' ) ) as $font => $stack ) {
	$four = '.abmm-header.abmm-header.abmm-header.abmm-header[data-abmm-font="' . $font . '"]';
	verify_look( false !== strpos( $front_css, $four . ",\n" . $four . " * {\n\tfont-family: " . $stack . ';' ), "frontend.css has the $font placement font." );
}

echo "Family looks: shadow and font passed.\n";

// ---- looks.css: Glow, Brutal, Aura and Corners on the bar, panels and drawer ----------

$looks_css = preg_replace( '#/\*.*?\*/#s', '', file_get_contents( dirname( __DIR__ ) . '/assets/css/looks.css' ) );
foreach ( array( 'glow', 'brutal', 'aura' ) as $new_look ) {
	verify_look( false !== strpos( $looks_css, '.abmm-family[data-abmmk-look="' . $new_look . '"]' ), "looks.css styles $new_look." );
	verify_look( 1 === preg_match( '/\.abmm-family\[data-abmmk-look="' . $new_look . '"\]\[data-abmmk-theme="dark"\]/', $looks_css ), "looks.css has a dark $new_look rule." );
	verify_look( 1 === preg_match( '/@media \(prefers-color-scheme: dark\)\s*\{[^@]*\[data-abmmk-look="' . $new_look . '"\]\[data-abmmk-theme="auto"\]/s', $looks_css ), "looks.css has an auto (dark system) $new_look rule." );
	// Panels stay solid: no blur, and the panel colour is never see-through.
	preg_match_all( '/[^{}]*data-abmmk-look="' . $new_look . '"[^{]*\{[^}]*\}/', $looks_css, $rules );
	foreach ( $rules[0] as $rule ) {
		verify_look( false === strpos( $rule, 'backdrop-filter' ), "$new_look panels are not blurred." );
		verify_look( 1 !== preg_match( '/--abmm-(panel|sidebar)-bg:[^;]*(transparent|rgba?\([^)]*\/)/', $rule ), "$new_look panels stay opaque: $rule" );
	}
}
foreach ( array( 'sharp' => '0px', 'soft' => '8px', 'round' => '24px' ) as $corner => $radius ) {
	verify_look( 1 === preg_match( '/\.abmm-family\[data-abmmk-corners="' . $corner . '"\]\s*\{[^}]*--abmm-radius:\s*' . preg_quote( $radius, '/' ) . '/', $looks_css ), "Corners $corner set the menu radius to $radius." );
	verify_look( 1 === preg_match( '/\[data-abmmk-corners="' . $corner . '"\][^{]*\.abmm-nav__drawer/', $looks_css ), "Corners $corner reach the drawer." );
}
// Corners come after every look rule, so they win.
$after_corners = substr( $looks_css, (int) strpos( $looks_css, 'data-abmmk-corners' ) );
verify_look( false !== strpos( $looks_css, 'data-abmmk-corners' ) && 0 === preg_match( '/\.abmm-family\[data-abmmk-look="[a-z]+"\](\[data-abmmk-theme="[a-z]+"\])?\s*\{[^}]*--abmm-radius/', $after_corners ), 'No look sets the radius after the Corners rules.' );
// Brutal's hard shadow stays still for reduced motion and drops in forced colours.
verify_look( 1 === preg_match( '/@media \(forced-colors: active\)[^@]*data-abmmk-look="(glow|brutal|aura)"[\s\S]*?box-shadow:\s*none/', $looks_css ), 'Forced colours drop the new looks\' shadows.' );

// Shadow comes after the Corners rules, and outranks the dark look rules.
$after_shadow = strpos( $looks_css, 'data-abmmk-shadow' );
verify_look( $after_shadow > strpos( $looks_css, 'data-abmmk-corners="round"' ), 'Shadow rules come last.' );
foreach ( array( 'none' => '0 0 #0000', 'soft' => '0 1px 2px', 'hard' => '4px 4px 0 var(--abmm-text)' ) as $shadow => $value ) {
	verify_look( 1 === preg_match( '/\.abmm-header\.abmm-family\[data-abmmk-shadow="' . $shadow . '"\]\s*\{\s*--abmm-look-shadow:\s*' . preg_quote( $value, '/' ) . '/', $looks_css ), "Shadow $shadow sets the menu shadow." );
}
verify_look( false !== strpos( $looks_css, '.abmm-header.abmm-family[data-abmmk-shadow]:not(.abmm-header--transparent)' ), 'A see-through bar gets no shadow.' );
verify_look( 1 === preg_match( '/\[data-abmmk-shadow\] \.abmm-nav__drawer/', $looks_css ), 'The phone drawer gets the shadow.' );
verify_look( 1 === preg_match( '/@media \(forced-colors: active\)[^@]*data-abmmk-shadow\][^@]*box-shadow:\s*none/', substr( $looks_css, $after_shadow ) ), 'Forced colours drop a chosen shadow.' );

echo "Family looks: looks.css passed.\n";
