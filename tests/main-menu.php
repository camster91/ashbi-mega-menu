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
function get_stylesheet() { return abmm_t( 'stylesheet' ) ?? 'testtheme'; }
function did_action( $hook ) { return abmm_t( 'did' )[ $hook ] ?? 1; }
function get_block_template( $id, $type = 'wp_template' ) {
	$GLOBALS['abmm_lookups'] = ( $GLOBALS['abmm_lookups'] ?? 0 ) + 1;
	$slug  = substr( (string) $id, strpos( (string) $id, '//' ) + 2 );
	$parts = abmm_t( 'parts' );
	if ( 'wp_template_part' !== $type || ! isset( $parts[ $slug ] ) ) {
		return null;
	}
	return (object) array( 'slug' => $slug, 'area' => $parts[ $slug ]['area'], 'content' => $parts[ $slug ]['content'] );
}
function get_block_templates( $query = array(), $type = 'wp_template' ) {
	$GLOBALS['abmm_lookups'] = ( $GLOBALS['abmm_lookups'] ?? 0 ) + 1;
	$out = array();
	foreach ( abmm_t( 'parts' ) as $slug => $part ) {
		if ( empty( $query['area'] ) || $query['area'] === $part['area'] ) {
			$out[] = get_block_template( 'testtheme//' . $slug, 'wp_template_part' );
		}
	}
	return $out;
}
class WP_Block_Patterns_Registry {
	public static function get_instance() { return new self(); }
	public function get_registered( $slug ) {
		$patterns = abmm_t( 'patterns' ) ?? array();
		return isset( $patterns[ $slug ] ) ? array( 'content' => $patterns[ $slug ] ) : null;
	}
}
function get_post( $id ) { return 42 === (int) $id ? (object) array( 'post_type' => 'wp_block', 'post_status' => 'publish', 'post_content' => 'NAV' ) : null; }
function parse_blocks( $content ) { return $GLOBALS['abmm_trees'][ $content ] ?? array(); }
function apply_filters( $hook, $value, ...$args ) {
	$filters = abmm_t( 'filters' );
	return is_array( $filters ) && isset( $filters[ $hook ] ) ? $filters[ $hook ]( $value, ...$args ) : $value;
}
function add_filter() {}
function wp_enqueue_style() {}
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
function wp_verify_nonce( $nonce, $action ) { $GLOBALS['abmm_nonce_checks'] = ( $GLOBALS['abmm_nonce_checks'] ?? 0 ) + 1; return abmm_t( 'nonce_ok' ) && 'nonce-' . $action === $nonce ? 1 : false; }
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
		static $sequence = 0;
		++$sequence;
		return $render ? $render( $menu_id, $args ) : '<nav class="abmm-nav" data-menu="' . $menu_id . '" id="abmm-' . $sequence . '"></nav>';
	}
}
class ABMM_Cache {
	public static function instance() { return new self(); }
	public function mark_changed() { ++$GLOBALS['abmm_test']['changed']; }
}

require_once __DIR__ . '/../includes/class-abmm-main-menu.php';

function abmm_mm() { return new ABMM_Main_Menu(); }
function abmm_count_lookups() { return $GLOBALS['abmm_lookups'] ?? 0; }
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

// Twenty Twenty-Five's header part only holds a pattern; the Navigation block is inside it.
// Synced patterns (core/block) and nested template parts are followed too.
$GLOBALS['abmm_trees']['VIA_PATTERN']  = array( array( 'blockName' => 'core/group', 'attrs' => array(), 'innerBlocks' => array( array( 'blockName' => 'core/pattern', 'attrs' => array( 'slug' => 'testtheme/header' ), 'innerBlocks' => array() ) ) ) );
$GLOBALS['abmm_trees']['VIA_SYNCED']   = array( array( 'blockName' => 'core/block', 'attrs' => array( 'ref' => 42 ), 'innerBlocks' => array() ) );
$GLOBALS['abmm_trees']['VIA_PART']     = array( array( 'blockName' => 'core/template-part', 'attrs' => array( 'slug' => 'inner-nav' ), 'innerBlocks' => array() ) );
$GLOBALS['abmm_trees']['LOOP']         = array( array( 'blockName' => 'core/pattern', 'attrs' => array( 'slug' => 'testtheme/loop' ), 'innerBlocks' => array() ) );
$GLOBALS['abmm_test']['patterns']      = array( 'testtheme/header' => 'NAV', 'testtheme/plain' => 'NONAV', 'testtheme/loop' => 'LOOP' );
foreach ( array( 'VIA_PATTERN' => 'a pattern', 'VIA_SYNCED' => 'a synced pattern', 'VIA_PART' => 'a nested template part' ) as $content => $what ) {
	abmm_set_test( 'parts', array( 'header' => array( 'area' => 'header', 'content' => $content ), 'inner-nav' => array( 'area' => 'uncategorized', 'content' => 'NAV' ) ) );
	check( 'block' === abmm_mm()->target()['type'], "Block: the Navigation block is found inside $what" );
}
abmm_set_test( 'parts', array( 'header' => array( 'area' => 'header', 'content' => 'LOOP' ) ) );
check( '' === abmm_mm()->target()['type'], 'Block: a pattern that includes itself ends, with no target' );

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

// Item 5: a switch to another theme of the same kind (block to block) turns it off too.
abmm_set_test( 'stylesheet', 'othertheme' );
$status = abmm_mm()->status();
check( ! $status['active'] && 'theme' === $status['reason'], 'A switch to another block theme turns the swap off quietly' );
abmm_set_test( 'stylesheet', null );
check( 'testtheme' === abmm_mm()->stored()['theme'] && abmm_mm()->status()['active'], 'save() stores the theme; switching back resumes it' );
// Choices saved before the theme was stored keep working.
$legacy = $database_options[ ABMM_Main_Menu::OPTION ];
unset( $legacy['theme'] );
update_option( ABMM_Main_Menu::OPTION, $legacy );
abmm_set_test( 'stylesheet', 'othertheme' );
check( '' === abmm_mm()->stored()['theme'] && abmm_mm()->status()['active'], 'A choice saved without a theme counts as matching' );
abmm_set_test( 'stylesheet', null );
abmm_mm()->save( 'm1', 7 );

// Item 8: before the main query is ready (Elementor Pro reads it) the answer is not remembered.
abmm_set_test( 'did', array( 'wp' => 0 ) );
$mm = abmm_mm();
check( 'm1' === $mm->swap_menu_id(), 'Early call: the swap is on' );
abmm_set_test( 'filters', array( 'abmm_main_menu_target' => static fn() => array( 'type' => '' ) ) );
check( '' === $mm->swap_menu_id(), 'An early answer is not frozen for the rest of the request' );
abmm_set_test( 'did', array( 'wp' => 1 ) );
check( '' === $mm->swap_menu_id(), 'Once the main query ran, the answer is worked out again' );
abmm_set_test( 'filters', array() );
check( '' === $mm->swap_menu_id(), 'and then kept for the rest of the request' );
abmm_set_test( 'did', null );

abmm_mm()->clear();
check( null === abmm_mm()->stored() && ! abmm_mm()->status()['set'], 'clear() removes the choice' );

echo "Main menu: target and state passed.\n";

// ---- Task 2: the swap on the site.
$nav  = '<nav class="wp-block-navigation">theme</nav>';
$part = static fn( $slug ) => array( 'blockName' => 'core/template-part', 'attrs' => array( 'slug' => $slug ) );
$navb = array( 'blockName' => 'core/navigation', 'attrs' => array() );

// Block theme, nothing set: nothing changes.
$mm = abmm_mm();
$mm->enter_block( $part( 'header' ) );
check( $nav === $mm->filter_block( $nav, $navb ), 'Nothing set: the Navigation block is untouched' );
$mm->filter_block( '', $part( 'header' ) );

abmm_mm()->save( 'm1', 7 );
abmm_set_test( 'render', static function ( $id, $args ) {
	$GLOBALS['abmm_test']['last_args'] = $args;
	return '<nav class="abmm-nav" data-menu="' . $id . '"></nav>';
} );
$mm  = abmm_mm();
$out = $mm->filter_block( $nav, $navb );
check( $nav === $out, 'A Navigation block outside any header part is untouched' );
$mm->enter_block( $part( 'header-large-title' ) );
$out = $mm->filter_block( $nav, $navb );
check( false !== strpos( $out, '<div class="abmm-main-menu-slot">' ) && false !== strpos( $out, 'data-menu="m1"' ) && false === strpos( $out, 'wp-block-navigation' ), 'Inside a header part the first Navigation block becomes the Ashbi menu' );
check( true === $GLOBALS['abmm_test']['last_args']['slot'] && '' === $GLOBALS['abmm_test']['last_args']['context'], 'Rendered as a slot, without page context while that is off' );
check( ! isset( $GLOBALS['abmm_test']['last_args']['look'] ) && ! isset( $GLOBALS['abmm_test']['last_args']['theme'] ), 'The main-menu swap renders the menu with its own look and theme' );
check( $nav === $mm->filter_block( $nav, $navb ), 'Only the first Navigation block in a header is replaced' );
$mm->filter_block( '<header></header>', $part( 'header-large-title' ) );
check( $nav === $mm->filter_block( $nav, $navb ), 'After the header part closes, Navigation blocks are untouched' );
$mm->enter_block( $part( 'footer' ) );
check( $nav === $mm->filter_block( $nav, $navb ), 'A footer part keeps its Navigation block' );
$mm->filter_block( '', $part( 'footer' ) );
$mm->enter_block( $part( 'header' ) );
check( $nav !== $mm->filter_block( $nav, $navb ), 'A second header part on the page gets its own swap' );
$mm->filter_block( '', $part( 'header' ) );

// Item 6: pre_render_block puts the menu in before core renders the Navigation block at all.
$mm = abmm_mm();
check( null === $mm->pre_render_block( null, $navb ), 'pre_render_block: a Navigation block outside any header part renders as usual' );
$mm->enter_block( $part( 'header' ) );
// A non-header part nested in the header keeps its own Navigation block, and closing it restores the header's state.
$mm->enter_block( $part( 'inner' ) );
check( null === $mm->pre_render_block( null, $navb ), 'pre_render_block: a Navigation block in a non-header part nested in the header renders as usual' );
$mm->filter_block( '', $part( 'inner' ) );
check( 'theirs' === $mm->pre_render_block( 'theirs', $navb ), 'pre_render_block: output another plugin already supplied is respected' );
check( null === $mm->pre_render_block( null, array( 'blockName' => 'core/site-title', 'attrs' => array() ) ), 'pre_render_block: other blocks render as usual' );
$out = $mm->pre_render_block( null, $navb );
check( is_string( $out ) && false !== strpos( $out, '<div class="abmm-main-menu-slot">' ) && false !== strpos( $out, 'data-menu="m1"' ), 'pre_render_block: the first Navigation block in a header part is the Ashbi menu, so core never renders it' );
check( null === $mm->pre_render_block( null, $navb ) && $nav === $mm->filter_block( $nav, $navb ), 'pre_render_block: only the first one, and render_block does not replace it again' );
$mm->filter_block( '<header></header>', $part( 'header' ) );
check( null === $mm->pre_render_block( null, $navb ), 'pre_render_block: after the header part closes, Navigation blocks render as usual' );
$mm->enter_block( $part( 'header' ) );
check( false !== strpos( (string) $mm->pre_render_block( null, $navb ), 'abmm-main-menu-slot' ), 'pre_render_block: a second header part gets its own swap' );
$mm->filter_block( '', $part( 'header' ) );
check( false !== strpos( file_get_contents( __DIR__ . '/../includes/class-abmm-main-menu.php' ), "add_filter( 'pre_render_block', array( \$this, 'pre_render_block' ), 10, 2 )" ), 'pre_render_block is hooked' );

abmm_set_test( 'contextual', true );
$mm = abmm_mm();
$mm->enter_block( $part( 'header' ) );
$mm->filter_block( $nav, $navb );
check( 'page' === $GLOBALS['abmm_test']['last_args']['context'], 'Page context is passed when contextual navigation is on, like a placed block' );
abmm_set_test( 'contextual', false );

// Review Focus 3: the menu renders nothing → the theme's menu stays.
abmm_set_test( 'render', static fn() => '' );
$mm = abmm_mm();
$mm->enter_block( $part( 'header' ) );
check( null === $mm->pre_render_block( null, $navb ), 'An empty render lets core render the Navigation block' );
check( $nav === $mm->filter_block( $nav, $navb ), 'An empty render keeps the theme\'s Navigation block' );
abmm_set_test( 'render', null );

// Never in the admin.
abmm_set_test( 'admin', true );
$mm = abmm_mm();
$mm->enter_block( $part( 'header' ) );
check( $nav === $mm->filter_block( $nav, $navb ) && '' === $mm->swap_menu_id(), 'No swap in the admin' );
abmm_set_test( 'admin', false );

// Classic theme.
abmm_set_test( 'block_theme', false );
abmm_set_test( 'locations', array( 'primary' => 'Primary', 'footer' => 'Footer' ) );
abmm_mm()->save( 'm1', 7 );
$mm = abmm_mm();
check( true === $mm->filter_has_nav_menu( false, 'primary' ) && false === $mm->filter_has_nav_menu( false, 'footer' ), 'has_nav_menu is true for the main location only' );
$out = $mm->filter_nav_menu( null, (object) array( 'theme_location' => 'primary' ) );
check( is_string( $out ) && false !== strpos( $out, 'abmm-main-menu-slot' ) && false !== strpos( $out, 'data-menu="m1"' ), 'wp_nav_menu for the main location returns the Ashbi menu' );
check( null === $mm->filter_nav_menu( null, (object) array( 'theme_location' => 'footer' ) ), 'Other locations are untouched' );
// Review Focus 1: a theme printing the location twice (desktop + mobile copy) shows one Ashbi menu, and no second theme menu.
// Themes such as Astra print the location twice (a desktop copy and a phone drawer copy, one hidden at a time):
// every copy must get the menu, or phone visitors open an empty drawer. Each copy is its own render, so IDs never clash.
$second = $mm->filter_nav_menu( null, (object) array( 'theme_location' => 'primary' ) );
check( is_string( $second ) && false !== strpos( $second, 'abmm-main-menu-slot' ) && $second !== $out, 'A second copy of the location gets its own Ashbi menu' );
check( 'other' === $mm->filter_nav_menu( 'other', (object) array( 'theme_location' => 'primary' ) ), 'Output another plugin already supplied is respected' );

abmm_set_test( 'render', static fn() => '' );
$mm = abmm_mm();
check( null === $mm->filter_nav_menu( null, (object) array( 'theme_location' => 'primary' ) ) && false === $mm->filter_has_nav_menu( false, 'primary' ), 'An empty render falls back to the theme\'s menu' );
abmm_set_test( 'render', null );

unset( $database_options[ ABMM_OPTION_KEY ]['m1'] );
$cached_options = array();
$mm             = abmm_mm();
check( null === $mm->filter_nav_menu( null, (object) array( 'theme_location' => 'primary' ) ) && false === $mm->filter_has_nav_menu( false, 'primary' ), 'An archived main menu falls back to the theme\'s menu' );
$database_options[ ABMM_OPTION_KEY ]['m1'] = $archived;
$cached_options                            = array();
abmm_mm()->clear();

// Sites that never use the feature pay nothing: no header lookups on page loads.
abmm_set_test( 'block_theme', true );
abmm_mm()->clear();
$_GET   = array();
$before = abmm_count_lookups();
$mm     = abmm_mm();
$mm->send_preview_headers();
$mm->enter_block( $part( 'header' ) );
$mm->pre_render_block( null, $navb );
$mm->filter_block( $nav, $navb );
$mm->filter_block( '', $part( 'header' ) );
$mm->filter_has_nav_menu( false, 'primary' );
$mm->filter_nav_menu( null, (object) array( 'theme_location' => 'primary' ) );
$mm->enqueue_theme_css();
check( $before === abmm_count_lookups(), 'Nothing set: page loads never look up the theme\'s header (' . ( abmm_count_lookups() - $before ) . ' lookups)' );

echo "Main menu: swap passed.\n";

// ---- Task 3: preview link (admins only; the swap for that request only).
abmm_set_test( 'block_theme', true );
abmm_mm()->clear();
$url = abmm_mm()->preview_url( 'm2' );
check( 0 === strpos( $url, 'https://example.com/?' ) && false !== strpos( $url, 'abmm_preview_main=m2' ) && false !== strpos( $url, '_abmmnonce=nonce-abmm_preview_main_m2' ), 'The preview link opens the home page with the menu and a nonce' );
$_GET = array( 'abmm_preview_main' => 'm2', '_abmmnonce' => 'nonce-abmm_preview_main_m2' );
$mm   = abmm_mm();
check( 'm2' === $mm->preview_menu_id() && 'm2' === $mm->swap_menu_id(), 'A valid preview swaps in that menu, though none is set' );
$mm->enter_block( $part( 'header' ) );
check( false !== strpos( $mm->filter_block( $nav, $navb ), 'data-menu="m2"' ), 'The preview shows in the header' );
$before = $GLOBALS['abmm_test']['nocache'];
$mm->send_preview_headers();
check( $before + 1 === $GLOBALS['abmm_test']['nocache'], 'A preview is never cached' );
$checks = $GLOBALS['abmm_nonce_checks'] ?? 0;
$mm     = abmm_mm();
for ( $i = 0; $i < 5; $i++ ) {
	$mm->swap_menu_id();
}
check( 'm2' === $mm->preview_menu_id() && $checks + 1 === $GLOBALS['abmm_nonce_checks'], 'The preview link is checked once per request (' . ( $GLOBALS['abmm_nonce_checks'] - $checks ) . ' checks)' );
abmm_mm()->save( 'm1', 7 );
check( 'm2' === abmm_mm()->swap_menu_id(), 'A preview wins over the saved main menu for that request' );
abmm_mm()->clear();

foreach ( array( 'logged_in' => false, 'can' => false, 'nonce_ok' => false ) as $key => $value ) {
	abmm_set_test( $key, $value );
	$mm = abmm_mm();
	check( '' === $mm->preview_menu_id() && '' === $mm->swap_menu_id(), "No preview when $key fails (Review Focus 4: a shared or stale link shows the normal site)" );
	$before = $GLOBALS['abmm_test']['nocache'];
	$mm->send_preview_headers();
	check( $before === $GLOBALS['abmm_test']['nocache'], "No preview headers when $key fails" );
	abmm_set_test( $key, true );
}
$_GET = array( 'abmm_preview_main' => 'm1', '_abmmnonce' => 'nonce-abmm_preview_main_m2' );
check( '' === abmm_mm()->preview_menu_id(), 'A nonce for another menu does not work' );
$_GET = array( 'abmm_preview_main' => 'gone', '_abmmnonce' => 'nonce-abmm_preview_main_gone' );
check( '' === abmm_mm()->preview_menu_id(), 'A menu that no longer exists is not previewed' );
$_GET = array( 'abmm_preview_main' => array( 'x' ), '_abmmnonce' => 'x' );
check( '' === abmm_mm()->preview_menu_id(), 'Odd input is ignored' );
$_GET = array();

echo "Main menu: preview passed.\n";

// ---- Task 4: setting it from the admin.
abmm_set_test( 'block_theme', true );
abmm_mm()->clear();
$GLOBALS['abmm_test']['changed'] = 0;
$result = abmm_mm()->set_from_request( 'gone', 7 );
check( is_wp_error( $result ) && 'abmm_main_menu_missing' === $result->get_error_code(), 'An unknown or archived menu cannot be set' );
$result = abmm_mm()->set_from_request( 'm3', 7 );
check( is_wp_error( $result ) && 'abmm_main_menu_not_ready' === $result->get_error_code() && 0 === strpos( $result->get_error_message(), 'Fix the checklist first: ' ) && false !== strpos( $result->get_error_message(), 'About' ), 'A menu with checklist issues names the first one' );
abmm_set_test( 'parts', array() );
$result = abmm_mm()->set_from_request( 'm1', 7 );
check( is_wp_error( $result ) && 'abmm_main_menu_no_target' === $result->get_error_code(), 'No main menu spot, no switch' );
abmm_set_test( 'parts', array( 'header' => array( 'area' => 'header', 'content' => 'NAV' ) ) );
check( null === abmm_mm()->stored() && 0 === $GLOBALS['abmm_test']['changed'], 'Refused requests change nothing' );

$state = abmm_mm()->set_from_request( 'm1', 7 );
check( is_array( $state ) && 'm1' === $state['menu_id'] && true === $state['active'] && 'the Navigation block in your Header' === $state['target_label'], 'A ready menu becomes the main menu' );
check( 7 === abmm_mm()->stored()['set_by'] && 1 === $GLOBALS['abmm_test']['changed'], 'It records who set it and clears page caches' );
$state = abmm_mm()->set_from_request( 'm2', 7 );
check( 'm2' === $state['menu_id'] && 'm2' === abmm_mm()->stored()['menu_id'], 'Setting another menu replaces the first' );
$state = abmm_mm()->unset_from_request();
check( '' === $state['menu_id'] && null === abmm_mm()->stored() && 3 === $GLOBALS['abmm_test']['changed'], 'Undo clears it and page caches' );

abmm_mm()->save( 'm1', 7 );
unset( $database_options[ ABMM_OPTION_KEY ]['m1'] );
$cached_options = array();
$state          = abmm_mm()->state();
check( 'm1' === $state['menu_id'] && false === $state['active'] && 'missing' === $state['reason'] && 'the menu was archived or deleted' === $state['reason_text'], 'The state explains an archived main menu' );
$database_options[ ABMM_OPTION_KEY ]['m1'] = $archived;
$cached_options                            = array();
abmm_set_test( 'block_theme', false );
abmm_set_test( 'locations', array() );
check( 'your theme changed' === abmm_mm()->state()['reason_text'], 'The state explains a theme change' );
abmm_set_test( 'block_theme', true );

// The setup guide counts the main menu as placed; the "check it" step stays open.
function get_user_option( $key, $user = 0 ) { return false; }
function get_user_meta() { return ''; }
require_once __DIR__ . '/../includes/class-abmm-admin.php';
$admin = ( new ReflectionClass( 'ABMM_Admin' ) )->newInstanceWithoutConstructor();
$guide = $admin->setup_guide_state( array( 'm1' => $database_options[ ABMM_OPTION_KEY ]['m1'] ), array( 'm1' => array( 'ready' => true, 'issues' => array() ) ) );
check( true === $guide['steps']['place'] && false === $guide['steps']['verify'] && 'm1' === $guide['menu_id'], 'The main menu counts as placed; checking it stays a step' );
abmm_mm()->clear();

echo "Main menu: admin actions passed.\n";
