<?php
/**
 * "Use as my main menu" in a real WordPress: the default block theme's header
 * Navigation block is swapped and comes back on undo; a classic location too.
 */
if ( ! defined( 'WP_CLI' ) || ! WP_CLI ) { exit; }
function abmm_mm_assert( $condition, $message ) { if ( ! $condition ) { WP_CLI::error( $message ); } }

$data   = ABMM_Data::instance();
$main   = ABMM_Main_Menu::instance();
$before = get_option( ABMM_Main_Menu::OPTION, null );
$id     = $data->create( 'Main menu test' );
abmm_mm_assert( is_string( $id ), 'Create a menu.' );
$classic_target = static fn() => array( 'type' => 'classic', 'location' => 'abmm_test_primary', 'label' => 'Primary' );
$core_nav_runs  = 0;
$count_core_nav = static function ( $content ) use ( &$core_nav_runs ) {
	++$core_nav_runs;
	return $content;
};
add_filter( 'render_block_core/navigation', $count_core_nav );
try {
	$menu          = $data->get( $id );
	$menu['items'] = array( array( 'id' => 'home', 'label' => 'Main menu home', 'type' => 'link', 'url' => home_url( '/' ) ) );
	abmm_mm_assert( true === $data->save( $id, $menu ), 'Save the menu.' );

	// Block theme (the wp-env default theme).
	abmm_mm_assert( wp_is_block_theme(), 'The default theme is a block theme.' );
	abmm_mm_assert( 'block' === $main->target()['type'], 'The header Navigation block is found.' );
	$header = static fn( $slug ) => do_blocks( '<!-- wp:template-part {"slug":"' . $slug . '","theme":"' . get_stylesheet() . '"} /-->' );
	abmm_mm_assert( false !== strpos( $header( 'header' ), 'wp-block-navigation' ), 'Before: the theme\'s Navigation block shows.' );
	abmm_mm_assert( $core_nav_runs > 0, 'Before: core renders the Navigation block.' );
	$main->save( $id, 1 );
	$core_nav_runs = 0;
	$html          = $header( 'header' );
	abmm_mm_assert( 0 === $core_nav_runs, 'After: core never renders the header Navigation block (pre_render_block).' );
	abmm_mm_assert( false !== strpos( $html, 'abmm-main-menu-slot' ) && false !== strpos( $html, 'Main menu home' ), 'After: the Ashbi menu is in the header.' );
	abmm_mm_assert( false === strpos( $html, 'wp-block-navigation' ), 'After: the theme\'s Navigation block is gone.' );
	if ( get_block_template( get_stylesheet() . '//header-large-title', 'wp_template_part' ) ) {
		abmm_mm_assert( false !== strpos( $header( 'header-large-title' ), 'abmm-main-menu-slot' ), 'Other header designs are swapped too.' );
	}
	abmm_mm_assert( false === strpos( do_blocks( '<!-- wp:navigation /-->' ), 'abmm-main-menu-slot' ), 'A Navigation block outside the header is untouched.' );
	$main->clear();
	abmm_mm_assert( false !== strpos( $header( 'header' ), 'wp-block-navigation' ), 'Undo: the theme\'s Navigation block is back.' );

	// Classic location (a theme that registers one and prints it with wp_nav_menu()).
	register_nav_menus( array( 'abmm_test_primary' => 'Primary' ) );
	add_filter( 'abmm_main_menu_target', $classic_target );
	$main->save( $id, 1 );
	abmm_mm_assert( has_nav_menu( 'abmm_test_primary' ), 'has_nav_menu() is true for the main location.' );
	$html = wp_nav_menu( array( 'theme_location' => 'abmm_test_primary', 'echo' => false, 'fallback_cb' => false ) );
	abmm_mm_assert( false !== strpos( (string) $html, 'abmm-nav' ) && false !== strpos( (string) $html, 'Main menu home' ), 'wp_nav_menu() prints the Ashbi menu.' );
	abmm_mm_assert( false !== get_option( ABMM_Main_Menu::OPTION ) && 'classic' === get_option( ABMM_Main_Menu::OPTION )['type'], 'The choice is stored with its target.' );
	$main->clear();
	abmm_mm_assert( ! has_nav_menu( 'abmm_test_primary' ), 'Undo: the location is empty again.' );
} finally {
	remove_filter( 'render_block_core/navigation', $count_core_nav );
	remove_filter( 'abmm_main_menu_target', $classic_target );
	unregister_nav_menu( 'abmm_test_primary' );
	$data->delete( $id );
	null === $before ? delete_option( ABMM_Main_Menu::OPTION ) : update_option( ABMM_Main_Menu::OPTION, $before, false );
}
WP_CLI::success( 'Main menu: block header swap, classic location and undo passed.' );
