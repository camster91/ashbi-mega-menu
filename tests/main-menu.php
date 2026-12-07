<?php
/**
 * "Use as my main menu": where the theme's main menu is, the stored choice, the swap, the preview and the admin actions.
 */
ob_start();
require __DIR__ . '/menu-save-cache.php';
ob_end_clean();

$fail_option        = null;
$wpdb->lock_result  = '1';
$database_options   = array(
	ABMM_OPTION_KEY     => array(
		'm1' => array( 'title' => 'Main', 'items' => array( array( 'type' => 'link', 'label' => 'Home', 'url' => 'https://example.com/' ) ) ),
		'm2' => array( 'title' => 'Other', 'items' => array( array( 'type' => 'link', 'label' => 'Shop', 'url' => 'https://example.com/shop' ) ) ),
		'm3' => array( 'title' => 'Broken', 'items' => array( array( 'type' => 'link', 'label' => 'About', 'url' => 'http://about' ) ) ),
	),
	ABMM_ARCHIVE_OPTION => array(),
);
$cached_options     = array();

// WordPress stubs, steered by globals.
$GLOBALS['abmm_test'] = array(
	'block_theme' => false,
	'locations'   => array(),
	'parts'       => array(), // slug => array( 'area' => ..., 'content' => ... )
	'filters'     => array(), // hook => callable
	'admin'       => false,
	'logged_in'   => true,
	'can'         => true,
	'nonce_ok'    => true,
	'get'         => array(),
	'render'      => null, // callable( $menu_id, $args ): string
	'changed'     => 0,
	'nocache'     => 0,
	'contextual'  => false,
	'user'        => 7,
);
function abmm_t( $key ) { return $GLOBALS['abmm_test'][ $key ] ?? null; }
function wp_is_block_theme() { return abmm_t( 'block_theme' ); }
function get_registered_nav_menus() { return abmm_t( 'locations' ); }
function get_stylesheet() { return 'testtheme'; }
function get_block_template( $id, $type = 'wp_template' ) {
	$slug  = substr( (string) $id, strpos( (string) $id, '//' ) + 2 );
	$parts = abmm_t( 'parts' );
	if ( 'wp_template_part' !== $type || ! isset( $parts[ $slug ] ) ) {
		return null;
	}
	return (object) array( 'slug' => $slug, 'area' => $parts[ $slug ]['area'], 'content' => $parts[ $slug ]['content'] );
}
function get_block_templates( $query = array(), $type = 'wp_template' ) {
	$out = array();
	foreach ( abmm_t( 'parts' ) as $slug => $part ) {
		if ( empty( $query['area'] ) || $query['area'] === $part['area'] ) {
			$out[] = get_block_template( 'testtheme//' . $slug, 'wp_template_part' );
		}
	}
	return $out;
}
function parse_blocks( $content ) { return $GLOBALS['abmm_trees'][ $content ] ?? array(); }
function apply_filters( $hook, $value, ...$args ) {
	$filters = abmm_t( 'filters' );
	return is_array( $filters ) && isset( $filters[ $hook ] ) ? $filters[ $hook ]( $value, ...$args ) : $value;
}
function add_filter() {}
function delete_option( $key ) {
	global $database_options, $cached_options;
	unset( $database_options[ $key ], $cached_options[ $key ] );
	return true;
}
function is_admin() { return abmm_t( 'admin' ); }
function wp_is_json_request() { return false; }
function is_feed() { return false; }
function is_user_logged_in() { return abmm_t( 'logged_in' ); }
function current_user_can( $cap ) { return abmm_t( 'can' ); }
function get_current_user_id() { return abmm_t( 'user' ); }
function wp_create_nonce( $action ) { return 'nonce-' . $action; }
function wp_verify_nonce( $nonce, $action ) { return abmm_t( 'nonce_ok' ) && 'nonce-' . $action === $nonce ? 1 : false; }
function wp_unslash( $value ) { return $value; }
function home_url( $path = '' ) { return 'https://example.com' . $path; }
function add_query_arg( $args, $url ) { return $url . '?' . http_build_query( $args ); }
function nocache_headers() { ++$GLOBALS['abmm_test']['nocache']; }
function esc_attr( $text ) { return htmlspecialchars( (string) $text, ENT_QUOTES ); }
function esc_html( $text ) { return htmlspecialchars( (string) $text, ENT_QUOTES ); }
function abmm_contextual_navigation_enabled() { return abmm_t( 'contextual' ); }
class ABMM_Frontend {
	public static function instance() { return new self(); }
	public function render( $menu_id, $args = array() ) {
		$render = abmm_t( 'render' );
		return $render ? $render( $menu_id, $args ) : '<nav class="abmm-nav" data-menu="' . $menu_id . '"></nav>';
	}
}
class ABMM_Cache {
	public static function instance() { return new self(); }
	public function mark_changed() { ++$GLOBALS['abmm_test']['changed']; }
}

require_once __DIR__ . '/../includes/class-abmm-main-menu.php';

function abmm_mm() { return new ABMM_Main_Menu(); }
function abmm_set_test( $key, $value ) { $GLOBALS['abmm_test'][ $key ] = $value; }
$nav_tree = array(
	array(
		'blockName'   => 'core/group',
		'attrs'       => array(),
		'innerBlocks' => array(
			array( 'blockName' => 'core/site-title', 'attrs' => array(), 'innerBlocks' => array() ),
			array( 'blockName' => 'core/navigation', 'attrs' => array(), 'innerBlocks' => array() ),
		),
	),
);
$GLOBALS['abmm_trees'] = array( 'NAV' => $nav_tree, 'NONAV' => array( array( 'blockName' => 'core/site-title', 'attrs' => array(), 'innerBlocks' => array() ) ) );

// ---- Task 1: where the main menu is.
abmm_set_test( 'locations', array( 'footer' => 'Footer', 'menu-1' => 'Primary', 'main' => 'Main' ) );
check( array( 'type' => 'classic', 'location' => 'main', 'label' => "your theme's “Main” menu" ) === abmm_mm()->target(), 'Classic: main beats menu-1 by pick order' );
abmm_set_test( 'locations', array( 'menu-1' => 'Primary', 'footer' => 'Footer' ) );
check( 'menu-1' === abmm_mm()->target()['location'], 'Classic: menu-1 is found' );
abmm_set_test( 'locations', array( 'footer' => 'Footer', 'social' => 'Social' ) );
check( '' === abmm_mm()->target()['type'], 'Classic: no known location means no target, never the footer' );
abmm_set_test( 'locations', array() );
check( '' === abmm_mm()->target()['type'], 'Classic: no locations, no target' );

abmm_set_test( 'block_theme', true );
abmm_set_test( 'parts', array( 'header' => array( 'area' => 'header', 'content' => 'NAV' ), 'footer' => array( 'area' => 'footer', 'content' => 'NAV' ) ) );
check( array( 'type' => 'block', 'location' => 'header', 'label' => 'the Navigation block in your Header' ) === abmm_mm()->target(), 'Block: nested navigation in the header part' );
abmm_set_test( 'parts', array( 'site-top' => array( 'area' => 'header', 'content' => 'NAV' ) ) );
check( 'block' === abmm_mm()->target()['type'], 'Block: any part whose area is header counts' );
abmm_set_test( 'parts', array( 'header' => array( 'area' => 'header', 'content' => 'NONAV' ) ) );
check( '' === abmm_mm()->target()['type'], 'Block: no navigation in the header, no target' );

abmm_set_test( 'parts', array( 'header' => array( 'area' => 'header', 'content' => 'NAV' ), 'header-large-title' => array( 'area' => 'header', 'content' => 'NAV' ), 'footer' => array( 'area' => 'footer', 'content' => 'NAV' ) ) );
$mm = abmm_mm();
check( $mm->is_header_part( 'header' ) && $mm->is_header_part( 'header-large-title' ), 'Every header-area part is a header part' );
check( ! $mm->is_header_part( 'footer' ) && ! $mm->is_header_part( 'missing' ), 'Footer and unknown parts are not header parts' );

$filters = array( 'abmm_main_menu_target' => static fn( $t ) => array( 'type' => 'classic', 'location' => 'primary', 'label' => 'x' ) );
abmm_set_test( 'filters', $filters );
check( 'primary' === abmm_mm()->target()['location'], 'The abmm_main_menu_target filter can correct the result' );
abmm_set_test( 'filters', array() );

// ---- Task 1: stored state and status.
check( null === abmm_mm()->stored() && false === abmm_mm()->status()['set'], 'Nothing set at first' );
abmm_mm()->save( 'm1', 7 );
$stored = abmm_mm()->stored();
check( 'm1' === $stored['menu_id'] && 'block' === $stored['type'] && 'header' === $stored['location'] && 7 === $stored['set_by'] && $stored['set_at'] > 0, 'save() stores the menu, target and who set it' );
$status = abmm_mm()->status();
check( $status['set'] && $status['active'] && '' === $status['reason'] && 'm1' === $status['menu_id'], 'Active when the target still matches and the menu exists' );

$archived                                 = $database_options[ ABMM_OPTION_KEY ]['m1'];
unset( $database_options[ ABMM_OPTION_KEY ]['m1'] );
$cached_options                           = array();
$status = abmm_mm()->status();
check( $status['set'] && ! $status['active'] && 'missing' === $status['reason'], 'An archived or deleted menu stops the swap' );
$database_options[ ABMM_OPTION_KEY ]['m1'] = $archived;
$cached_options                            = array();
check( abmm_mm()->status()['active'], 'Restoring the menu brings it back with no extra click' );

abmm_set_test( 'block_theme', false );
abmm_set_test( 'locations', array( 'primary' => 'Primary' ) );
$status = abmm_mm()->status();
check( ! $status['active'] && 'theme' === $status['reason'], 'A theme switch turns the swap off quietly' );
abmm_set_test( 'block_theme', true );
check( abmm_mm()->status()['active'], 'Switching back resumes it' );

abmm_mm()->clear();
check( null === abmm_mm()->stored() && ! abmm_mm()->status()['set'], 'clear() removes the choice' );

echo "Main menu: target and state passed.\n";
