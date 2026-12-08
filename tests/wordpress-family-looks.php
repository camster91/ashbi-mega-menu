<?php
/**
 * Family looks in a real WordPress: an older menu loads neither the kit nor the
 * looks style; a family-look menu loads both and renders inside the kit wrapper.
 */
if ( ! defined( 'WP_CLI' ) || ! WP_CLI ) { exit; }
function abmm_fl_assert( $condition, $message ) { if ( ! $condition ) { WP_CLI::error( $message ); } }

$data     = ABMM_Data::instance();
$frontend = ABMM_Frontend::instance();
$reset    = static function () {
	foreach ( array( 'abmm-frontend', 'abmm-kit', 'abmm-looks' ) as $handle ) {
		wp_dequeue_style( $handle );
	}
};
$ids = array();
// On a real page the styles are registered on wp_enqueue_scripts, before any menu renders.
$frontend->register_assets();
try {
	abmm_fl_assert( file_exists( ABMM_PLUGIN_DIR . 'assets/ashbi-ui/front.css' ), 'The kit stylesheet ships with the plugin.' );
	abmm_fl_assert( file_exists( ABMM_PLUGIN_DIR . 'assets/css/looks.css' ), 'The looks stylesheet ships with the plugin.' );

	// An older menu: look '' (saved before family looks existed).
	$older = $data->create( 'Older look test' );
	abmm_fl_assert( is_string( $older ), 'Create an older-style menu.' );
	$ids[]                     = $older;
	$menu                      = $data->get( $older );
	$menu['settings']['look']  = '';
	$menu['settings']['theme'] = 'light';
	abmm_fl_assert( true === $data->save( $older, $menu ), 'Save the older-style menu.' );
	$reset();
	$html = $frontend->render( $older );
	abmm_fl_assert( false === strpos( $html, 'abmmk-ui' ), 'An older menu renders without the kit wrapper.' );
	abmm_fl_assert( ! wp_style_is( 'abmm-kit', 'enqueued' ) && ! wp_style_is( 'abmm-looks', 'enqueued' ), 'An older menu loads neither the kit nor the looks style.' );

	// A new menu gets the Minimal family look.
	$family = $data->create( 'Family look test' );
	abmm_fl_assert( is_string( $family ), 'Create a family-look menu.' );
	$ids[] = $family;
	abmm_fl_assert( 'minimal' === $data->get( $family )['settings']['look'], 'A new menu starts on the Minimal look.' );
	$reset();
	$html = $frontend->render( $family );
	abmm_fl_assert( false !== strpos( $html, 'abmmk-ui abmm-family' ) && false !== strpos( $html, 'data-abmmk-look="minimal"' ), 'A family-look menu renders inside the kit wrapper.' );
	abmm_fl_assert( wp_style_is( 'abmm-kit', 'enqueued' ) && wp_style_is( 'abmm-looks', 'enqueued' ), 'A family-look menu loads the kit and the looks style.' );
} finally {
	foreach ( $ids as $id ) {
		$data->delete( $id );
	}
}
WP_CLI::success( 'Family looks: assets and wrapper passed in WordPress.' );
